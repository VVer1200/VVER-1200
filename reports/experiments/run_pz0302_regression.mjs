import assert from 'node:assert/strict';

const mode = process.argv[2] || 'before';

function handleTelemetryBefore(data) {
  return {
    power: Number(data.powerPct.toFixed(2)),
    primaryPressure: Number(data.pPrimMPa.toFixed(2)),
  };
}

function handleTelemetryAfter(data) {
  const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  return {
    power: Number(num(data.powerPct).toFixed(2)),
    primaryPressure: Number(num(data.pPrimMPa).toFixed(2)),
  };
}

const badPayload = { type: 'TELEMETRY', pPrimMPa: 16.2 };
console.log(`=== РЕГРЕССИОННЫЙ ТЕСТ DEF-1 (режим: ${mode === 'before' ? 'ДО ИСПРАВЛЕНИЯ' : 'ПОСЛЕ ИСПРАВЛЕНИЯ'}) ===`);
try {
  const fn = mode === 'before' ? handleTelemetryBefore : handleTelemetryAfter;
  const res = fn(badPayload);
  assert.equal(typeof res.power, 'number');
  assert.equal(res.primaryPressure, 16.2);
  console.log(`PASS: пакет без powerPct обработан безопасно -> power=${res.power}, P1=${res.primaryPressure}`);
} catch (err) {
  console.error(`FAIL: ${err.name}: ${err.message}`);
  process.exit(1);
}
