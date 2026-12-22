// run_pz0302_07.mjs — инструментальная проверка защитной меры DEF-1 + контроль размера кадра WS (ПЗ 07)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('C:/Users/Полина/.gemini/antigravity/brain/8bbf94e2-f1ab-498b-95ee-08aed0b32360/scratch/lab_runs/pz0302_07');
fs.mkdirSync(ROOT, { recursive: true });

const safeNumber = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

class ProtectedTelemetryGateway {
  constructor(maxFrameBytes = 65536) {
    this.maxFrameBytes = maxFrameBytes;
    this.uiState = { powerPct: 100.0, pPrimMPa: 16.2, updates: 0 };
    this.diagLog = [];
    this.jsonParseCalls = 0;
  }

  onRawMessage(rawStr, opId) {
    const byteLen = Buffer.byteLength(rawStr, 'utf8');
    // Защитная мера: проверка размера ДО вызова JSON.parse
    if (byteLen > this.maxFrameBytes) {
      this.diagLog.push(`op=${opId} code=ERR_FRAME_LIMIT bytes=${byteLen} limit=${this.maxFrameBytes} action=REJECTED`);
      return { accepted: false, code: 'ERR_FRAME_LIMIT', bytes: byteLen, uiUpdates: this.uiState.updates };
    }
    let data;
    try {
      this.jsonParseCalls++;
      data = JSON.parse(rawStr);
    } catch {
      this.diagLog.push(`op=${opId} code=ERR_INVALID_JSON bytes=${byteLen} action=REJECTED`);
      return { accepted: false, code: 'ERR_INVALID_JSON', bytes: byteLen, uiUpdates: this.uiState.updates };
    }
    if (!data || typeof data !== 'object' || data.type !== 'TELEMETRY') {
      this.diagLog.push(`op=${opId} code=ERR_SCHEMA bytes=${byteLen} action=REJECTED`);
      return { accepted: false, code: 'ERR_SCHEMA', bytes: byteLen, uiUpdates: this.uiState.updates };
    }
    // DEF-1 санитизация числовых полей
    const sanitizedPower = Number(safeNumber(data.powerPct, 0).toFixed(2));
    const sanitizedPPrim = Number(safeNumber(data.pPrimMPa, 0).toFixed(2));
    const sanitized = (data.powerPct !== sanitizedPower || data.pPrimMPa !== sanitizedPPrim);
    this.uiState = { powerPct: sanitizedPower, pPrimMPa: sanitizedPPrim, updates: this.uiState.updates + 1 };
    this.diagLog.push(`op=${opId} code=${sanitized ? 'OK_SANITIZED' : 'OK'} bytes=${byteLen} action=ACCEPTED`);
    return { accepted: true, code: sanitized ? 'OK_SANITIZED' : 'OK', bytes: byteLen, uiState: { ...this.uiState } };
  }
}

function makeSizedPayload(targetBytes, canary = '') {
  const base = { type: 'TELEMETRY', powerPct: 99.8, pPrimMPa: 16.15, pad: canary };
  let s = JSON.stringify(base);
  const diff = targetBytes - Buffer.byteLength(s, 'utf8');
  if (diff > 0) {
    base.pad = canary + 'x'.repeat(diff);
    s = JSON.stringify(base);
  }
  return s;
}

const TEST_LIMIT = 256;
const gw = new ProtectedTelemetryGateway(TEST_LIMIT);
const CANARY = 'SECRET_CANARY_TOKEN_9981';

const pNominal  = makeSizedPayload(210);
const pBoundary = makeSizedPayload(256);
const pOver     = makeSizedPayload(257, CANARY);
const pMalformed = JSON.stringify({ type: 'TELEMETRY', powerPct: 'NaN_BAD', pPrimMPa: null });
const pRecovery = makeSizedPayload(210);

const parseBeforeOver = gw.jsonParseCalls;
const r1 = gw.onRawMessage(pNominal, 'OP-01');
const r2 = gw.onRawMessage(pBoundary, 'OP-02');
const parseBeforeR3 = gw.jsonParseCalls;
const uiBeforeR3 = { ...gw.uiState };
const r3 = gw.onRawMessage(pOver, 'OP-03');
const parseAfterR3 = gw.jsonParseCalls;
const uiAfterR3 = { ...gw.uiState };
const r4 = gw.onRawMessage(pMalformed, 'OP-04');
const r5 = gw.onRawMessage(pRecovery, 'OP-05');

const canaryLeaked = gw.diagLog.some(line => line.includes(CANARY));

const result = {
  prodLimitBytes: 65536,
  testLimitBytes: TEST_LIMIT,
  scenarios: [
    { id: 'OP-01', name: 'Штатный (210 байт)', bytes: Buffer.byteLength(pNominal), res: r1 },
    { id: 'OP-02', name: 'Точная граница (256 байт)', bytes: Buffer.byteLength(pBoundary), res: r2 },
    {
      id: 'OP-03', name: 'Превышение лимита (257 байт)', bytes: Buffer.byteLength(pOver), res: r3,
      jsonParseSkipped: parseBeforeR3 === parseAfterR3,
      uiUnchanged: JSON.stringify(uiBeforeR3) === JSON.stringify(uiAfterR3)
    },
    { id: 'OP-04', name: 'Повреждённые поля DEF-1', bytes: Buffer.byteLength(pMalformed), res: r4 },
    { id: 'OP-05', name: 'Контрольный штатный после отказа', bytes: Buffer.byteLength(pRecovery), res: r5 }
  ],
  diagLog: gw.diagLog,
  canaryLeaked
};

fs.writeFileSync(path.join(ROOT, 'pz0302_07_results.json'), JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify(result, null, 2));
