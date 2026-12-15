/**
 * @file server.ts
 * @description Интеграционный сервер реального времени для ВВЭР-1200.
 * Обеспечивает WebSocket-стриминг телеметрии (20 Гц) и прием команд управления от Unity / панели экзаменатора.
 */

import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { ReactorEngine } from './simulation/reactor-engine.js';
import { AnnunciatorLamps, ControlInputs, ReactorState } from './core/types.js';
import { clampFinite, finiteOrFallback } from './control/command-sanitizer.js';

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const MODE = process.env.NODE_ENV || 'development';
const VERSION = '1.0.0';
const BUILD_ID = 'kt01-v1';
const MAX_WS_BUFFER_BYTES = 64 * 1024; // 64 КБ: порог backpressure на клиента WS
const engine = new ReactorEngine();

// Исходное стационарное состояние органов управления (100% Nnom)
function getDefaultInputs(): ControlInputs {
  return {
    rodPositionTarget: 0.70,
    rodControlMode: 'MANUAL',
    boronInjectionRate: 0.0,
    boronPumpActive: false,
    pureWaterPumpActive: false,
    turbineValveTarget: 1.00,
    turbineStopValvesOpen: true,
    feedwaterControlMode: 'AUTO',
    feedwaterFlowTarget: 1773.25,
    pzrControlMode: 'AUTO',
    pzrSprayValveTarget: 0.0,
    pzrHeaterPowerTarget: 0.18,
    rcpActive: [true, true, true, true],
    rcpSpeedTarget: 1.0,
    bruKTarget: -1, // -1 = AUTO
    bruATarget: -1, // -1 = AUTO
    gridConnected: true,
    manualScram: false
  };
}

export interface TelemetryPayload {
  type: 'TELEMETRY';
  time: number;
  powerMW: number;
  powerPct: number;
  qFissMW: number;
  fuelTempC: number;
  periodSec: number;
  boronPpm: number;
  reactivityTotalPcm: number;
  reactivityDopplerPcm: number;
  reactivityCoolantPcm: number;
  reactivityRodsPcm: number;
  reactivityBoronPcm: number;
  pPrimMPa: number;
  coreInTempC: number;
  coreOutTempC: number;
  deltaTC: number;
  tCoolAvgC: number;
  flowPrimKgS: number;
  levelPzrM: number;
  pzrHeaterPowerMW: number;
  pzrHeaterGroups: number;
  pzrSprayFlowKgS: number;
  rcpStates: [boolean, boolean, boolean, boolean];
  rcpCountActive: number;
  rcpSpeed: number;
  pSecMPa: number;
  steamFlowKgS: number;
  turbFlowKgS: number;
  bruKFlowKgS: number;
  bruAFlowKgS: number;
  levelSgM: number;
  electricMW: number;
  turbMechMW: number;
  turbRpm: number;
  freqHz: number;
  turbineStopValvesOpen: boolean;
  gridBreakerClosed: boolean;
  rodPosActual: number;
  rodPosTarget: number;
  valveActual: number;
  valveTarget: number;
  pzrControlMode: ControlInputs['pzrControlMode'];
  fwControlMode: ControlInputs['feedwaterControlMode'];
  boronPumpRunning: boolean;
  pureWaterPumpRunning: boolean;
  scramActive: boolean;
  lamps: AnnunciatorLamps;
  diagnostics: {
    isSteadyState: boolean;
    energyErrorMW: number;
    energyRelPct: number;
    numericalStable: boolean;
  };
}

let currentInputs: ControlInputs = getDefaultInputs();
let latestState: ReactorState | null = null;
let reusableTelemetry: TelemetryPayload | null = null;

export function buildTelemetryPayload(
  state: ReactorState,
  inputs: ControlInputs,
): TelemetryPayload {
  return {
    type: 'TELEMETRY',
    time: state.simulationTime,

    // Нейтроника и тепло
    powerMW: state.derived.Q_thermal,
    powerPct: state.derived.powerPercent,
    qFissMW: state.derived.Q_fiss,
    fuelTempC: state.derived.T_fuel_C,
    periodSec: state.derived.reactor_period_s,
    boronPpm: state.internal.C_boron,

    // Реактивность
    reactivityTotalPcm: state.derived.reactivity_total_pcm,
    reactivityDopplerPcm: state.derived.reactivity_doppler_pcm,
    reactivityCoolantPcm: state.derived.reactivity_coolant_pcm,
    reactivityRodsPcm: state.derived.reactivity_rods_pcm,
    reactivityBoronPcm: state.derived.reactivity_boron_pcm,

    // Первый контур
    pPrimMPa: state.derived.P_prim_MPa,
    coreInTempC: state.derived.T_core_in_C,
    coreOutTempC: state.derived.T_core_out_C,
    deltaTC: state.derived.deltaT_core,
    tCoolAvgC: state.derived.T_cool_avg_C,
    flowPrimKgS: state.internal.W_prim,
    levelPzrM: state.derived.level_pzr_m,
    pzrHeaterPowerMW: state.equipment.pzrHeaterPowerActual,
    pzrHeaterGroups: state.equipment.pzrHeaterGroupsActive,
    pzrSprayFlowKgS: state.equipment.pzrSprayFlowActual,

    // Главные насосы (4 петли)
    rcpStates: state.equipment.rcpStates,
    rcpCountActive: state.equipment.rcpCountActive,
    rcpSpeed: state.equipment.rcpSpeedActual,

    // Второй контур и ПГ
    pSecMPa: state.derived.P_sec_MPa,
    steamFlowKgS: state.derived.D_steam_total,
    turbFlowKgS: state.derived.D_turb,
    bruKFlowKgS: state.derived.D_bruK,
    bruAFlowKgS: state.derived.D_bruA,
    levelSgM: state.derived.level_sg_m,

    // Турбогенератор
    electricMW: state.derived.P_electric,
    turbMechMW: state.derived.N_turb_mech,
    turbRpm: (state.internal.omega_turb * 60) / (2 * Math.PI),
    freqHz: state.derived.frequency_Hz,
    turbineStopValvesOpen: state.equipment.turbineStopValvesOpen,
    gridBreakerClosed: state.equipment.gridBreakerClosed,

    // Органы управления
    rodPosActual: state.equipment.rodPositionActual,
    rodPosTarget: inputs.rodPositionTarget,
    valveActual: state.equipment.turbineValveActual,
    valveTarget: inputs.turbineValveTarget,
    pzrControlMode: inputs.pzrControlMode,
    fwControlMode: inputs.feedwaterControlMode,
    boronPumpRunning: state.equipment.boronPumpRunning,
    pureWaterPumpRunning: state.equipment.pureWaterPumpRunning,
    scramActive: state.equipment.scramActive,

    // 29 Сигнальных Ламп / Табло БЩУ
    lamps: state.alarms.lamps,

    // Диагностика
    diagnostics: {
      isSteadyState: state.diagnostics.isSteadyState,
      energyErrorMW: state.diagnostics.energyBalanceErrorMW,
      energyRelPct: state.diagnostics.energyBalanceRelPercent,
      numericalStable: state.diagnostics.numericalStable,
    },
  };
}

function populateTelemetryPayload(
  target: TelemetryPayload,
  state: ReactorState,
  inputs: ControlInputs,
): TelemetryPayload {
  target.time = state.simulationTime;
  target.powerMW = state.derived.Q_thermal;
  target.powerPct = state.derived.powerPercent;
  target.qFissMW = state.derived.Q_fiss;
  target.fuelTempC = state.derived.T_fuel_C;
  target.periodSec = state.derived.reactor_period_s;
  target.boronPpm = state.internal.C_boron;
  target.reactivityTotalPcm = state.derived.reactivity_total_pcm;
  target.reactivityDopplerPcm = state.derived.reactivity_doppler_pcm;
  target.reactivityCoolantPcm = state.derived.reactivity_coolant_pcm;
  target.reactivityRodsPcm = state.derived.reactivity_rods_pcm;
  target.reactivityBoronPcm = state.derived.reactivity_boron_pcm;
  target.pPrimMPa = state.derived.P_prim_MPa;
  target.coreInTempC = state.derived.T_core_in_C;
  target.coreOutTempC = state.derived.T_core_out_C;
  target.deltaTC = state.derived.deltaT_core;
  target.tCoolAvgC = state.derived.T_cool_avg_C;
  target.flowPrimKgS = state.internal.W_prim;
  target.levelPzrM = state.derived.level_pzr_m;
  target.pzrHeaterPowerMW = state.equipment.pzrHeaterPowerActual;
  target.pzrHeaterGroups = state.equipment.pzrHeaterGroupsActive;
  target.pzrSprayFlowKgS = state.equipment.pzrSprayFlowActual;
  target.rcpStates = state.equipment.rcpStates;
  target.rcpCountActive = state.equipment.rcpCountActive;
  target.rcpSpeed = state.equipment.rcpSpeedActual;
  target.pSecMPa = state.derived.P_sec_MPa;
  target.steamFlowKgS = state.derived.D_steam_total;
  target.turbFlowKgS = state.derived.D_turb;
  target.bruKFlowKgS = state.derived.D_bruK;
  target.bruAFlowKgS = state.derived.D_bruA;
  target.levelSgM = state.derived.level_sg_m;
  target.electricMW = state.derived.P_electric;
  target.turbMechMW = state.derived.N_turb_mech;
  target.turbRpm = (state.internal.omega_turb * 60) / (2 * Math.PI);
  target.freqHz = state.derived.frequency_Hz;
  target.turbineStopValvesOpen = state.equipment.turbineStopValvesOpen;
  target.gridBreakerClosed = state.equipment.gridBreakerClosed;
  target.rodPosActual = state.equipment.rodPositionActual;
  target.rodPosTarget = inputs.rodPositionTarget;
  target.valveActual = state.equipment.turbineValveActual;
  target.valveTarget = inputs.turbineValveTarget;
  target.pzrControlMode = inputs.pzrControlMode;
  target.fwControlMode = inputs.feedwaterControlMode;
  target.boronPumpRunning = state.equipment.boronPumpRunning;
  target.pureWaterPumpRunning = state.equipment.pureWaterPumpRunning;
  target.scramActive = state.equipment.scramActive;
  target.lamps = state.alarms.lamps;
  target.diagnostics.isSteadyState = state.diagnostics.isSteadyState;
  target.diagnostics.energyErrorMW = state.diagnostics.energyBalanceErrorMW;
  target.diagnostics.energyRelPct = state.diagnostics.energyBalanceRelPercent;
  target.diagnostics.numericalStable = state.diagnostics.numericalStable;
  return target;
}

export interface ServerCommand {
  action: string;
  value?: number | boolean | string;
  fault?: string;
  index?: number | string;
}

type CommandHandler = (cmd: ServerCommand) => void;
type CommandGroupHandler = (cmd: ServerCommand) => boolean;

function isServerCommand(data: unknown): data is ServerCommand {
  return (
    typeof data === 'object' &&
    data !== null &&
    typeof (data as { action?: unknown }).action === 'string'
  );
}

function dispatchFromMap(
  handlers: Record<string, CommandHandler>,
  cmd: ServerCommand,
): boolean {
  if (!Object.prototype.hasOwnProperty.call(handlers, cmd.action)) {
    return false;
  }
  handlers[cmd.action](cmd);
  return true;
}

function parseAutoManualMode(value: ServerCommand['value']): 'AUTO' | 'MANUAL' {
  return value === 'AUTO' ? 'AUTO' : 'MANUAL';
}

// 1. Воздействия сценариев инструктора / экзаменатора
function injectPressureSurge(): void {
  currentInputs.pzrControlMode = 'MANUAL';
  currentInputs.pzrHeaterPowerTarget = 2.52; // Максимальная мощность ТЭН
  currentInputs.pzrSprayValveTarget = 0.0;  // Закрыт впрыск
}

function injectSgLevelDrop(): void {
  currentInputs.feedwaterControlMode = 'MANUAL';
  currentInputs.feedwaterFlowTarget = 400.0; // Снижение расхода питательной воды
}

const FAULT_HANDLERS: Record<string, () => void> = {
  RCP2_TRIP: () => { currentInputs.rcpActive[1] = false; },
  'Отключение ГЦН-2': () => { currentInputs.rcpActive[1] = false; },
  PRESSURE_SURGE: injectPressureSurge,
  'Рост давления первого контура': injectPressureSurge,
  SG_LEVEL_DROP: injectSgLevelDrop,
  'Снижение уровня в ПГ': injectSgLevelDrop,
  GRID_LOSS: () => { currentInputs.gridConnected = false; },
  'Отключение генератора от сети': () => { currentInputs.gridConnected = false; },
  AZ_TRIP: () => { currentInputs.manualScram = true; },
  'Аварийная защита': () => { currentInputs.manualScram = true; },
};

function handleFaultCommand(cmd: ServerCommand): boolean {
  if (cmd.action !== 'INJECT_FAULT') {
    return false;
  }
  const fault = cmd.fault || cmd.value;
  console.log(`[SERVER] Инструктор инициировал воздействие: ${fault}`);
  if (typeof fault === 'string' && Object.prototype.hasOwnProperty.call(FAULT_HANDLERS, fault)) {
    FAULT_HANDLERS[fault]();
  }
  return true;
}

// 2. СУЗ и реактивность
function handleManualScram(): void {
  currentInputs.manualScram = true;
  console.log('[SERVER] СРАБОТАЛА АВАРИЙНАЯ ЗАЩИТА АЗ-1 (РУЧНОЙ СБРОС СТЕРЖНЕЙ)!');
}

const REACTIVITY_HANDLERS: Record<string, CommandHandler> = {
  SET_ROD_TARGET: (cmd) => {
    currentInputs.rodPositionTarget = clampFinite(cmd.value, 0.0, 1.0, currentInputs.rodPositionTarget);
  },
  SET_ROD_MODE: (cmd) => {
    currentInputs.rodControlMode = parseAutoManualMode(cmd.value);
  },
  SET_BORON_PUMP: (cmd) => {
    currentInputs.boronPumpActive = Boolean(cmd.value);
    if (currentInputs.boronPumpActive) currentInputs.pureWaterPumpActive = false;
  },
  SET_PURE_WATER_PUMP: (cmd) => {
    currentInputs.pureWaterPumpActive = Boolean(cmd.value);
    if (currentInputs.pureWaterPumpActive) currentInputs.boronPumpActive = false;
  },
  SET_BORON_RATE: (cmd) => {
    currentInputs.boronInjectionRate = finiteOrFallback(cmd.value, currentInputs.boronInjectionRate);
  },
  SCRAM: handleManualScram,
  TRIP_AZ: handleManualScram,
};

function handleReactivityCommand(cmd: ServerCommand): boolean {
  return dispatchFromMap(REACTIVITY_HANDLERS, cmd);
}

// 3. Главные циркуляционные насосы (4 петли) и 1-й контур
const PRIMARY_LOOP_HANDLERS: Record<string, CommandHandler> = {
  TOGGLE_RCP: (cmd) => {
    const pumpIdx = Number(cmd.index);
    if (pumpIdx >= 0 && pumpIdx < 4) {
      currentInputs.rcpActive[pumpIdx] = Boolean(cmd.value);
      console.log(`[SERVER] ГЦН-${pumpIdx + 1}: ${currentInputs.rcpActive[pumpIdx] ? 'ВКЛ' : 'ОТКЛ'}`);
    }
  },
  SET_RCP_SPEED: (cmd) => {
    currentInputs.rcpSpeedTarget = clampFinite(cmd.value, 0.2, 1.0, currentInputs.rcpSpeedTarget);
  },
};

function handlePrimaryLoopCommand(cmd: ServerCommand): boolean {
  return dispatchFromMap(PRIMARY_LOOP_HANDLERS, cmd);
}

// 4. Компенсатор давления и парогенераторы (питательная вода)
const PRESSURIZER_AND_SG_HANDLERS: Record<string, CommandHandler> = {
  SET_PZR_MODE: (cmd) => {
    currentInputs.pzrControlMode = parseAutoManualMode(cmd.value);
  },
  SET_PZR_SPRAY: (cmd) => {
    currentInputs.pzrSprayValveTarget = clampFinite(cmd.value, 0.0, 1.0, currentInputs.pzrSprayValveTarget);
  },
  SET_PZR_HEATERS: (cmd) => {
    currentInputs.pzrHeaterPowerTarget = clampFinite(cmd.value, 0.0, 2.52, currentInputs.pzrHeaterPowerTarget);
  },
  SET_FW_MODE: (cmd) => {
    currentInputs.feedwaterControlMode = parseAutoManualMode(cmd.value);
  },
  SET_FW_FLOW: (cmd) => {
    currentInputs.feedwaterFlowTarget = clampFinite(cmd.value, 0.0, 2400.0, currentInputs.feedwaterFlowTarget);
  },
};

function handlePressurizerAndSgCommand(cmd: ServerCommand): boolean {
  return dispatchFromMap(PRESSURIZER_AND_SG_HANDLERS, cmd);
}

// 5. Турбоустановка, БРУ, энергосистема и сброс блока в 100%
const TURBINE_AND_RESET_HANDLERS: Record<string, CommandHandler> = {
  SET_TURBINE_VALVE: (cmd) => {
    currentInputs.turbineValveTarget = clampFinite(cmd.value, 0.0, 1.1, currentInputs.turbineValveTarget);
  },
  TRIP_TURBINE: (cmd) => {
    currentInputs.turbineStopValvesOpen = Boolean(cmd.value);
    console.log(`[SERVER] Стопорные клапаны турбины (СК ТП): ${currentInputs.turbineStopValvesOpen ? 'ОТКРЫТЫ' : 'ПОСАЖЕНЫ (ТРИП ТУРБИНЫ)'}`);
  },
  SET_BRU_K: (cmd) => {
    currentInputs.bruKTarget = finiteOrFallback(cmd.value, currentInputs.bruKTarget);
  },
  SET_BRU_A: (cmd) => {
    currentInputs.bruATarget = finiteOrFallback(cmd.value, currentInputs.bruATarget);
  },
  TOGGLE_GRID: (cmd) => {
    currentInputs.gridConnected = Boolean(cmd.value);
    console.log(`[SERVER] Генератор: ${currentInputs.gridConnected ? 'ПОДКЛЮЧЕН К СЕТИ' : 'ОТКЛЮЧЕН ОТ СЕТИ'}`);
  },
  RESET: () => {
    currentInputs = getDefaultInputs();
    engine.reset();
    console.log('[SERVER] Энергоблок сброшен в исходный стационарный режим 100%');
  },
};

function handleTurbineAndResetCommand(cmd: ServerCommand): boolean {
  return dispatchFromMap(TURBINE_AND_RESET_HANDLERS, cmd);
}

const COMMAND_GROUP_HANDLERS: CommandGroupHandler[] = [
  handleFaultCommand,
  handleReactivityCommand,
  handlePrimaryLoopCommand,
  handlePressurizerAndSgCommand,
  handleTurbineAndResetCommand,
];

// Функция применения управляющих команд
function applyCommand(cmd: ServerCommand): void {
  for (const handleGroup of COMMAND_GROUP_HANDLERS) {
    if (handleGroup(cmd)) {
      return;
    }
  }
  console.warn('[SERVER] Неизвестная команда:', cmd);
}

function applyParsedCommand(parsed: unknown): void {
  if (isServerCommand(parsed)) {
    applyCommand(parsed);
  } else {
    console.warn('[SERVER] Неизвестная команда:', parsed);
  }
}

function tryServeDashboard(pathname: string, res: http.ServerResponse): boolean {
  if (pathname !== '/' && pathname !== '/index.html') {
    return false;
  }
  const htmlPath = path.resolve('TEST_DASHBOARD.html');
  if (!fs.existsSync(htmlPath)) {
    return false;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(htmlPath).pipe(res);
  return true;
}

function handleStatusRequest(res: http.ServerResponse): void {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({
    status: 'online',
    version: VERSION,
    buildId: BUILD_ID,
    mode: MODE,
    simTime: engine.getState().simulationTime,
    inputs: currentInputs,
    isSteadyState: engine.getState().diagnostics.isSteadyState
  }));
}

function handleTelemetryRequest(res: http.ServerResponse): void {
  if (!latestState) {
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Telemetry not initialized yet' }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(buildTelemetryPayload(latestState, currentInputs)));
}

function handleCommandPost(req: http.IncomingMessage, res: http.ServerResponse): void {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    try {
      const parsed: unknown = JSON.parse(body);
      applyParsedCommand(parsed);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
    }
  });
}

// 1. Создаем HTTP сервер с CORS и REST-эндпоинтами
const server = http.createServer((req, res) => {
  // Настройка CORS для взаимодействия с панелью React
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host}`);

  if (tryServeDashboard(parsedUrl.pathname, res)) {
    return;
  }

  if (parsedUrl.pathname === '/api/status' && req.method === 'GET') {
    handleStatusRequest(res);
    return;
  }

  if (parsedUrl.pathname === '/api/telemetry' && req.method === 'GET') {
    handleTelemetryRequest(res);
    return;
  }

  if (parsedUrl.pathname === '/api/command' && req.method === 'POST') {
    handleCommandPost(req, res);
    return;
  }

  res.writeHead(404);
  res.end('Not found. Open http://localhost:3000/');
});

// 2. Создаем WebSocket сервер поверх HTTP
const wss = new WebSocketServer({ server });

wss.on('connection', (ws: WebSocket) => {
  console.log('[SERVER] Клиент подключился (панель экзаменатора / Unity 3D / пульт)');

  ws.on('message', (data: string) => {
    try {
      const parsed: unknown = JSON.parse(data.toString());
      applyParsedCommand(parsed);
    } catch (e) {
      console.error('[SERVER] Ошибка разбора команды WebSocket:', e);
    }
  });

  ws.on('close', () => {
    console.log('[SERVER] Клиент отключился');
  });
});

function hasOpenWebSocketClients(): boolean {
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      return true;
    }
  }
  return false;
}

function broadcastTelemetry(message: string): void {
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN && client.bufferedAmount < MAX_WS_BUFFER_BYTES) {
      client.send(message);
    }
  }
}

// 3. Главный физический цикл симуляции Real-Time (20 Гц: dt = 0.05 с = 50 мс)
const DT = 0.05;
setInterval(() => {
  const state = engine.step(DT, currentInputs);
  latestState = state;

  if (!hasOpenWebSocketClients()) {
    return;
  }

  reusableTelemetry = reusableTelemetry
    ? populateTelemetryPayload(reusableTelemetry, state, currentInputs)
    : buildTelemetryPayload(state, currentInputs);

  const message = JSON.stringify(reusableTelemetry);
  broadcastTelemetry(message);
}, DT * 1000);

server.listen(PORT, () => {
  console.log('========================================================================');
  console.log(`  [VVER-1200 SIM SERVER] СЕРВЕР СИМУЛЯЦИИ УСПЕШНО ЗАПУЩЕН!`);
  console.log(`  Версия: ${VERSION} (Сборка: ${BUILD_ID}) | Режим: ${MODE}`);
  console.log(`  Порт: ${PORT}`);
  console.log(`  HTTP API: http://localhost:${PORT}/api/status`);
  console.log(`  WebSocket телеметрия (20 Гц): ws://localhost:${PORT}`);
  console.log(`  Тестовый веб-пульт: http://localhost:${PORT}`);
  console.log('========================================================================\n');
});