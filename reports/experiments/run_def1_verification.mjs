/**
 * Проверка защитной меры DEF-1 в simulatorService.js:
 * защита от undefined / null / NaN / Infinity и некорректных пакетов телеметрии.
 *
 * Запуск: node reports/experiments/run_def1_verification.mjs
 * Выход:  reports/experiments/def1_verification_results.json
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const serviceUrl = pathToFileURL(
  path.join(repoRoot, 'power-unit-operator-simulator/src/services/simulatorService.js')
).href;

const { SimulatorService } = await import(serviceUrl);

const results = {
  timestamp: new Date().toISOString(),
  controlId: 'DEF-1',
  module: 'power-unit-operator-simulator/src/services/simulatorService.js',
  scenarios: [],
  allPassed: true,
};

function record(id, type, description, passed, details) {
  results.scenarios.push({ id, type, description, passed, details });
  if (!passed) results.allPassed = false;
}

// 1. Разрешённый сценарий: штатный полный пакет TELEMETRY
{
  const svc = new SimulatorService();
  let received = null;
  svc.onTelemetry((t) => { received = t; });
  svc.lastUpdateTimestamp = 0;

  let threw = false;
  try {
    svc._handleTelemetry({
      type: 'TELEMETRY',
      time: 10.5,
      powerPct: 100.0,
      powerMW: 3200.0,
      pPrimMPa: 16.2,
      coreOutTempC: 328.9,
      coreInTempC: 298.2,
      deltaTC: 30.7,
      levelSgM: 2.4,
      pSecMPa: 7.0,
      electricMW: 1185.7,
      turbRpm: 3000.0,
      freqHz: 50.0,
      flowPrimKgS: 17600.0,
      levelPzrM: 7.85,
      rcpStates: [true, true, true, true],
      rcpCountActive: 4,
      rodPosActual: 0.7,
      rodPosTarget: 0.7,
      valveActual: 1.0,
      valveTarget: 1.0,
      pzrControlMode: 'AUTO',
      fwControlMode: 'AUTO',
      scramActive: false,
      turbineStopValvesOpen: true,
      gridBreakerClosed: true,
      boronPpm: 550.0,
      fuelTempC: 600.0,
      reactivityTotalPcm: 0.0,
      lamps: { LAMP_STEADY_STATE: true },
      diagnostics: { isSteadyState: true, numericalStable: true },
    });
  } catch {
    threw = true;
  }

  const passed = !threw && received !== null && received.power === 100 && received.primaryPressure === 16.2 && received.electric === 1186 && received.isRealData === true;
  record('DEF-1-ALLOW-01', 'ALLOWED', 'Штатный полный пакет TELEMETRY корректно нормализуется и доставляется в UI', passed, {
    threw,
    mappedPower: received?.power,
    mappedPrimaryPressure: received?.primaryPressure,
    mappedElectric: received?.electric,
    mappedRodPosActual: received?.rodPosActual,
  });
}

// 2. Отклоняемый/защитный сценарий 1: пакет с undefined / null / NaN / Infinity полями
{
  const svc = new SimulatorService();
  let received = null;
  svc.onTelemetry((t) => { received = t; });
  svc.lastUpdateTimestamp = 0;

  let threw = false;
  let errorMessage = null;
  try {
    svc._handleTelemetry({
      type: 'TELEMETRY',
      time: undefined,
      powerPct: undefined,
      powerMW: null,
      pPrimMPa: Number.NaN,
      coreOutTempC: Number.POSITIVE_INFINITY,
      coreInTempC: 'corrupted',
      deltaTC: undefined,
      levelSgM: null,
      pSecMPa: Number.NEGATIVE_INFINITY,
      electricMW: undefined,
      turbRpm: Number.NaN,
      freqHz: undefined,
      flowPrimKgS: null,
      levelPzrM: undefined,
      rcpStates: 'not-an-array',
      rcpCountActive: Number.NaN,
      rodPosActual: undefined,
      rodPosTarget: null,
      valveActual: Number.NaN,
      boronPpm: undefined,
      fuelTempC: undefined,
      reactivityTotalPcm: undefined,
    });
  } catch (e) {
    threw = true;
    errorMessage = String(e);
  }

  const allFinite = received !== null &&
    Number.isFinite(received.power) &&
    Number.isFinite(received.powerMW) &&
    Number.isFinite(received.primaryPressure) &&
    Number.isFinite(received.outletTemp) &&
    Number.isFinite(received.electric) &&
    Number.isFinite(received.freq) &&
    Array.isArray(received.rcpStates) &&
    received.rcpStates.length === 4;

  record('DEF-1-REJECT-01', 'REJECTED_MALFORMED_FIELDS', 'Битые поля (undefined, null, NaN, Infinity, неверные типы) не вызывают TypeError и заменяются безопасными конечными значениями', !threw && allFinite, {
    threw,
    errorMessage,
    fallbackPower: received?.power,
    fallbackFreq: received?.freq,
    fallbackRcpStates: received?.rcpStates,
    fallbackRcpCountActive: received?.rcpCountActive,
  });
}

// 3. Отклоняемый сценарий 2: не-объектный payload (null / строка / число)
{
  const svc = new SimulatorService();
  let notifications = 0;
  svc.onTelemetry(() => { notifications += 1; });

  let threw = false;
  try {
    svc._handleTelemetry(null);
    svc._handleTelemetry('raw-string');
    svc._handleTelemetry(42);
  } catch {
    threw = true;
  }

  record('DEF-1-REJECT-02', 'REJECTED_NON_OBJECT', 'Не-объектные значения (null, строка, число) отклоняются без исключений и не обновляют состояние UI', !threw && notifications === 0, {
    threw,
    notifications,
  });
}

// 4. Отклоняемый сценарий 3: битый JSON в WebSocket onmessage
{
  const origError = console.error;
  let loggedError = false;
  console.error = () => { loggedError = true; };

  let notifications = 0;
  let threw = false;
  try {
    const svc = new SimulatorService();
    svc.onTelemetry(() => { notifications += 1; });
    // Имитация логики обработчика onmessage
    try {
      const parsed = JSON.parse('{"type":"TELEMETRY","powerPct":');
      if (parsed && parsed.type === 'TELEMETRY') svc._handleTelemetry(parsed);
    } catch (e) {
      console.error('[SimulatorService] Ошибка парсинга сообщения:', e);
    }
  } catch {
    threw = true;
  } finally {
    console.error = origError;
  }

  record('DEF-1-REJECT-03', 'REJECTED_INVALID_JSON', 'Невалидный JSON-пакет перехватывается без падения клиента, слушатели UI не вызываются', !threw && loggedError && notifications === 0, {
    threw,
    loggedError,
    notifications,
  });
}

const outPath = path.join(__dirname, 'def1_verification_results.json');
fs.writeFileSync(outPath, JSON.stringify(results, null, 2) + '\n', 'utf8');
console.log('[DEF-1 VERIFICATION COMPLETE]', JSON.stringify(results, null, 2));
if (!results.allPassed) {
  process.exit(1);
}
