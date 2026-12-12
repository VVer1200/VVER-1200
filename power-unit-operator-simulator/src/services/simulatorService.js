// Назначение файла: Сервис WebSocket: команды серверу, телеметрия и состояние подключения.
/**
 * @file simulatorService.js
 * @description Модуль WebSocket связи клиентской панели экзаменатора с сервером симулятора ВВЭР-1200.
 */
const DEFAULT_WS_URL = process.env.REACT_APP_SIM_WS_URL || 'ws://localhost:3000';

const safeNumber = (value, fallback = 0) => (
    typeof value === 'number' && Number.isFinite(value) ? value : fallback
);

const safeFixed = (value, digits, fallback = 0) => (
    Number(safeNumber(value, fallback).toFixed(digits))
);

const safeRound = (value, fallback = 0) => (
    Math.round(safeNumber(value, fallback))
);

export const ALARM_NAMES = {
    LAMP_AZ1: 'Срабатывание аварийной защиты АЗ-1 (сброс стержней СУЗ)',
    LAMP_AZ2: 'Срабатывание аварийной защиты АЗ-2',
    LAMP_PZ1: 'Срабатывание предупредительной защиты ПЗ-1',
    LAMP_CRIT_POWER: 'Превышение критической мощности > 107%',
    LAMP_CRIT_PERIOD: 'Критический период реактора < 10 с',
    LAMP_P_PRIM_HIGH_TRIP: 'Аварийное давление 1-го контура > 17.6 МПа',
    LAMP_P_PRIM_LOW_TRIP: 'Аварийное падение давления 1-го контура < 14.5 МПа',
    LAMP_T_OUT_HIGH_TRIP: 'Аварийная температура на выходе АЗ > 335 °C',
    LAMP_SG_LEVEL_LOW_TRIP: 'Аварийный уровень в парогенераторе < 1.8 м',
    LAMP_TURBINE_TRIPPED: 'Срабатывание стопорных клапанов турбины (СК ТП)',
    LAMP_GRID_DISCONNECT: 'Отключение генератора от энергосистемы',
    LAMP_POWER_WARN: 'Предупредительная сигнализация: мощность > 104%',
    LAMP_PERIOD_WARN: 'Предупредительная сигнализация: период < 20 с',
    LAMP_P_PRIM_WARN: 'Предупредительная сигнализация: давление P1 > 16.6 МПа',
    LAMP_P_SEC_WARN: 'Предупредительная сигнализация: давление P2 > 7.5 МПа',
    LAMP_SG_LEVEL_HIGH: 'Предупредительная сигнализация: высокий уровень в ПГ',
    LAMP_RCP1_OFF: 'Отключение ГЦН-1',
    LAMP_RCP2_OFF: 'Отключение ГЦН-2',
    LAMP_RCP3_OFF: 'Отключение ГЦН-3',
    LAMP_RCP4_OFF: 'Отключение ГЦН-4',
    LAMP_BRU_K_OPEN: 'Открытие сбросных клапанов БРУ-К',
    LAMP_BRU_A_OPEN: 'Открытие сбросных клапанов БРУ-А',
    LAMP_PZR_HEATERS_FULL: 'ТЭН компенсатора давления включены на максимум',
    LAMP_PZR_SPRAY_ON: 'Впрыск в компенсатор давления включен',
    LAMP_BORON_INJECTION: 'Подача борного концентрата в 1-й контур',
    LAMP_PURE_WATER: 'Подача чистой воды (дилюция)',
};

export class SimulatorService {
    constructor() {
        this.ws = null;
        this.url = DEFAULT_WS_URL;
        this.status = 'disconnected'; // 'connected' | 'connecting' | 'disconnected'
        this.reconnectTimer = null;
        this.shouldReconnect = true;
        this.telemetryListeners = new Set();
        this.statusListeners = new Set();
        this.alarmListeners = new Set();
        this.linkQualityListeners = new Set();
        this.lastLamps = {};
        this.lastTelemetry = null;
        this.lastUpdateTimestamp = 0;
        this.packetTimestamps = [];
        this.lastPacketTimestamp = 0;
        this.linkQualityTimer = null;
        this.linkQuality = { hz: 0, lastPacketAgeMs: 0, stale: false };
    }

    connect(url = DEFAULT_WS_URL) {
        this.url = url;
        this.shouldReconnect = true;
        if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
            return;
        }
        this._setStatus('connecting');
        try {
            const socket = new WebSocket(this.url);
            this.ws = socket;

            socket.onopen = () => {
                if (this.ws !== socket) {
                    return;
                }
                this.lastUpdateTimestamp = 0;
                this.packetTimestamps = [];
                this.lastPacketTimestamp = Date.now();
                this._startLinkQualityMonitor();
                this._setStatus('connected');
                if (this.reconnectTimer) {
                    clearTimeout(this.reconnectTimer);
                    this.reconnectTimer = null;
                }
            };

            socket.onclose = () => {
                if (this.ws !== socket) {
                    return;
                }
                this.ws = null;
                this._stopLinkQualityMonitor();
                this._setStatus('disconnected');
                if (this.shouldReconnect) {
                    this._scheduleReconnect();
                }
            };

            socket.onerror = () => {
                if (this.ws !== socket) {
                    return;
                }
                this._setStatus('disconnected');
            };

            socket.onmessage = (event) => {
                if (this.ws !== socket) {
                    return;
                }
                try {
                    const data = JSON.parse(event.data);
                    if (data && data.type === 'TELEMETRY') {
                        this._handleTelemetry(data);
                    }
                }
                catch (e) {
                    console.error('[SimulatorService] Ошибка парсинга сообщения:', e);
                }
            };
        }
        catch (e) {
            this.ws = null;
            this._setStatus('disconnected');
            if (this.shouldReconnect) {
                this._scheduleReconnect();
            }
        }
    }

    disconnect() {
        this.shouldReconnect = false;
        this._stopLinkQualityMonitor();
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        if (this.ws) {
            const socket = this.ws;
            this.ws = null;
            socket.onopen = null;
            socket.onclose = null;
            socket.onerror = null;
            socket.onmessage = null;
            socket.close();
        }
        this._setStatus('disconnected');
    }

    _scheduleReconnect() {
        if (!this.shouldReconnect || this.reconnectTimer) {
            return;
        }
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (this.shouldReconnect) {
                this.connect(this.url);
            }
        }, 2000);
    }

    _setStatus(status) {
        if (this.status !== status) {
            this.status = status;
            this.statusListeners.forEach((listener) => listener(status));
        }
    }

    _startLinkQualityMonitor() {
        if (this.linkQualityTimer) {
            clearInterval(this.linkQualityTimer);
        }
        this.linkQualityTimer = setInterval(() => {
            this._updateLinkQuality(Date.now(), false);
        }, 250);
    }

    _stopLinkQualityMonitor() {
        if (this.linkQualityTimer) {
            clearInterval(this.linkQualityTimer);
            this.linkQualityTimer = null;
        }
        this.packetTimestamps = [];
        this.lastPacketTimestamp = 0;
        const next = { hz: 0, lastPacketAgeMs: 0, stale: false };
        if (this.linkQuality.hz !== 0 || this.linkQuality.stale || this.linkQuality.lastPacketAgeMs !== 0) {
            this.linkQuality = next;
            this.linkQualityListeners.forEach((listener) => listener(next));
        }
    }

    _updateLinkQuality(now, isNewPacket) {
        if (isNewPacket) {
            this.packetTimestamps.push(now);
            this.lastPacketTimestamp = now;
        }
        const cutoff = now - 1000;
        while (this.packetTimestamps.length > 0 && this.packetTimestamps[0] < cutoff) {
            this.packetTimestamps.shift();
        }
        const hz = this.packetTimestamps.length;
        const lastPacketAgeMs = this.lastPacketTimestamp > 0 ? Math.max(0, now - this.lastPacketTimestamp) : 0;
        const stale = this.status === 'connected' && this.lastPacketTimestamp > 0 && lastPacketAgeMs > 500;
        const staleChanged = this.linkQuality.stale !== stale;

        // На каждом пакете фиксируем метку времени; публикацию в UI делаем по таймеру (250 мс) или при смене stale
        if (isNewPacket && !staleChanged) {
            return;
        }

        if (
            staleChanged ||
            this.linkQuality.hz !== hz ||
            this.linkQuality.lastPacketAgeMs !== lastPacketAgeMs
        ) {
            this.linkQuality = { hz, lastPacketAgeMs, stale };
            this.linkQualityListeners.forEach((listener) => listener(this.linkQuality));
        }
    }

    getLinkQuality() {
        return { ...this.linkQuality };
    }

    _handleTelemetry(data) {
        if (!data || typeof data !== 'object') {
            return;
        }
        const now = Date.now();
        this._updateLinkQuality(now, true);
        // Проверка новых аварийных ламп
        if (data.lamps && typeof data.lamps === 'object') {
            for (const [lampId, active] of Object.entries(data.lamps)) {
                if (active && !this.lastLamps[lampId] && ALARM_NAMES[lampId]) {
                    const alarmText = ALARM_NAMES[lampId];
                    this.alarmListeners.forEach((listener) => listener({ id: lampId, text: alarmText }));
                }
            }
            this.lastLamps = { ...data.lamps };
        }
        // Нормализация параметров для UI с защитой от undefined/NaN
        const rcpStates = Array.isArray(data.rcpStates) && data.rcpStates.length === 4
            ? data.rcpStates.map(Boolean)
            : [true, true, true, true];
        const mapped = {
            power: safeFixed(data.powerPct, 2, 0),
            powerMW: safeFixed(data.powerMW, 1, 0),
            primaryPressure: safeFixed(data.pPrimMPa, 2, 0),
            outletTemp: safeFixed(data.coreOutTempC, 1, 0),
            inletTemp: safeFixed(data.coreInTempC, 1, 0),
            deltaT: safeFixed(data.deltaTC, 1, 0),
            sgLevel: safeFixed(data.levelSgM, 2, 0),
            secondaryPressure: safeFixed(data.pSecMPa, 2, 0),
            electric: safeRound(data.electricMW, 0),
            rpm: safeRound(data.turbRpm, 0),
            freq: safeFixed(data.freqHz, 2, 50),
            flowPrimKgS: safeRound(data.flowPrimKgS, 0),
            levelPzrM: safeFixed(data.levelPzrM, 2, 0),
            rcpStates,
            rcpCountActive: typeof data.rcpCountActive === 'number' && Number.isFinite(data.rcpCountActive)
                ? data.rcpCountActive
                : rcpStates.filter(Boolean).length,
            rodPosActual: safeFixed(safeNumber(data.rodPosActual, 0) * 100, 1, 0),
            rodPosTarget: safeFixed(safeNumber(data.rodPosTarget, 0) * 100, 1, 0),
            valveActual: safeFixed(safeNumber(data.valveActual, 0) * 100, 1, 0),
            valveTarget: safeFixed(safeNumber(data.valveTarget, 0) * 100, 1, 0),
            pzrControlMode: data.pzrControlMode || 'AUTO',
            fwControlMode: data.fwControlMode || 'AUTO',
            scramActive: Boolean(data.scramActive),
            turbineStopValvesOpen: Boolean(data.turbineStopValvesOpen),
            gridBreakerClosed: Boolean(data.gridBreakerClosed),
            boronPpm: safeFixed(data.boronPpm, 1, 0),
            fuelTempC: safeFixed(data.fuelTempC, 1, 0),
            reactivityTotalPcm: safeFixed(data.reactivityTotalPcm, 1, 0),
            lamps: data.lamps && typeof data.lamps === 'object' ? data.lamps : {},
            diagnostics: data.diagnostics && typeof data.diagnostics === 'object' ? data.diagnostics : {},
            simTime: safeNumber(data.time, 0),
            isRealData: true,
        };
        this.lastTelemetry = mapped;
        // Ограничение частоты обновления слушателей React до 10-15 раз в секунду (плавный UI без перегрузки CPU)
        if (now - this.lastUpdateTimestamp >= 70) {
            this.lastUpdateTimestamp = now;
            this.telemetryListeners.forEach((listener) => listener(mapped));
        }
    }

    // Подписки
    onTelemetry(listener) {
        this.telemetryListeners.add(listener);
        if (this.lastTelemetry) {
            listener(this.lastTelemetry);
        }
        return () => this.telemetryListeners.delete(listener);
    }

    onStatusChange(listener) {
        this.statusListeners.add(listener);
        listener(this.status);
        return () => this.statusListeners.delete(listener);
    }

    onAlarm(listener) {
        this.alarmListeners.add(listener);
        return () => this.alarmListeners.delete(listener);
    }

    onLinkQuality(listener) {
        this.linkQualityListeners.add(listener);
        listener(this.linkQuality);
        return () => this.linkQualityListeners.delete(listener);
    }

    // Отправка управляющих команд на сервер строго по контракту API_AND_PROTOCOLS.md
    sendCmd(action, value) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            let payload;
            if (value === undefined || value === null) {
                payload = { action };
            }
            else if (typeof value === 'object') {
                payload = { action, ...value };
            }
            else {
                payload = { action, value };
            }
            this.ws.send(JSON.stringify(payload));
            return true;
        }
        console.warn('[SimulatorService] Команда не отправлена: нет соединения с сервером');
        return false;
    }

    // Специфические воздействия экзаменатора
    injectEvent(label) {
        switch (label) {
            case 'Отключение ГЦН-2':
                return this.tripRcp(1);
            case 'Рост давления первого контура':
                return this.injectPressureSurge();
            case 'Снижение уровня в ПГ':
                return this.injectSgLevelDrop();
            case 'Отключение генератора от сети':
                return this.tripGrid();
            case 'Сброс АЗ-1':
            case 'Аварийная защита':
                return this.tripAz();
            default:
                return this.sendCmd('INJECT_FAULT', { fault: label });
        }
    }

    setRodTarget(value) {
        const clamped = Math.max(0.0, Math.min(1.0, Number(value)));
        return this.sendCmd('SET_ROD_TARGET', Number.isFinite(clamped) ? clamped : 0.7);
    }

    tripRcp(index = 1) {
        return this.sendCmd('TOGGLE_RCP', { index, value: false });
    }

    restoreRcp(index = 1) {
        return this.sendCmd('TOGGLE_RCP', { index, value: true });
    }

    setPzrMode(mode = 'AUTO') {
        return this.sendCmd('SET_PZR_MODE', mode === 'MANUAL' ? 'MANUAL' : 'AUTO');
    }

    setPzrHeaters(powerMW = 0.0) {
        const clamped = Math.max(0.0, Math.min(2.52, Number(powerMW)));
        return this.sendCmd('SET_PZR_HEATERS', Number.isFinite(clamped) ? clamped : 0.0);
    }

    setPzrSpray(opening = 0.0) {
        const clamped = Math.max(0.0, Math.min(1.0, Number(opening)));
        return this.sendCmd('SET_PZR_SPRAY', Number.isFinite(clamped) ? clamped : 0.0);
    }

    injectPressureSurge() {
        const okMode = this.setPzrMode('MANUAL');
        const okHeaters = this.setPzrHeaters(2.52);
        const okSpray = this.setPzrSpray(0.0);
        return okMode && okHeaters && okSpray;
    }

    injectSgLevelDrop() {
        const okMode = this.sendCmd('SET_FW_MODE', 'MANUAL');
        const okFlow = this.sendCmd('SET_FW_FLOW', 400.0);
        return okMode && okFlow;
    }

    tripGrid() {
        return this.sendCmd('TOGGLE_GRID', false);
    }

    tripAz() {
        return this.sendCmd('TRIP_AZ');
    }

    scram() {
        return this.tripAz();
    }

    resetSim() {
        return this.sendCmd('RESET');
    }
}

export const simulatorService = new SimulatorService();
export default simulatorService;
