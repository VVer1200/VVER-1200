// Назначение файла: Модульные тесты контракта команд, нормализации телеметрии и автопереподключения simulatorService.
import { SimulatorService } from '../simulatorService';

class MockWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    constructor(url) {
        this.url = url;
        this.readyState = MockWebSocket.CONNECTING;
        this.sent = [];
        MockWebSocket.instances.push(this);
    }

    send(data) {
        this.sent.push(JSON.parse(data));
    }

    close() {
        this.readyState = MockWebSocket.CLOSED;
        if (this.onclose) {
            this.onclose();
        }
    }

    emitOpen() {
        this.readyState = MockWebSocket.OPEN;
        if (this.onopen) {
            this.onopen();
        }
    }

    emitMessage(payload) {
        if (this.onmessage) {
            this.onmessage({ data: JSON.stringify(payload) });
        }
    }

    emitClose() {
        this.readyState = MockWebSocket.CLOSED;
        if (this.onclose) {
            this.onclose();
        }
    }
}

MockWebSocket.instances = [];

describe('SimulatorService — контракт команд и устойчивость WebSocket', () => {
    const originalWebSocket = global.WebSocket;

    beforeEach(() => {
        jest.useFakeTimers();
        MockWebSocket.instances = [];
        global.WebSocket = MockWebSocket;
    });

    afterEach(() => {
        jest.useRealTimers();
        global.WebSocket = originalWebSocket;
    });

    test('отправляет команды TOGGLE_RCP, SET_ROD_TARGET, SET_PZR_*, TRIP_AZ, RESET строго по контракту', () => {
        const service = new SimulatorService();
        service.connect('ws://localhost:3000');
        const ws = MockWebSocket.instances[0];
        ws.emitOpen();

        expect(service.tripRcp(1)).toBe(true);
        expect(service.restoreRcp(1)).toBe(true);
        expect(service.setRodTarget(0.85)).toBe(true);
        expect(service.setRodTarget(1.5)).toBe(true);
        expect(service.injectPressureSurge()).toBe(true);
        expect(service.tripAz()).toBe(true);
        expect(service.scram()).toBe(true);
        expect(service.resetSim()).toBe(true);

        expect(ws.sent).toEqual([
            { action: 'TOGGLE_RCP', index: 1, value: false },
            { action: 'TOGGLE_RCP', index: 1, value: true },
            { action: 'SET_ROD_TARGET', value: 0.85 },
            { action: 'SET_ROD_TARGET', value: 1 },
            { action: 'SET_PZR_MODE', value: 'MANUAL' },
            { action: 'SET_PZR_HEATERS', value: 2.52 },
            { action: 'SET_PZR_SPRAY', value: 0 },
            { action: 'TRIP_AZ' },
            { action: 'TRIP_AZ' },
            { action: 'RESET' },
        ]);
    });

    test('безопасно нормализует битые/неполные пакеты TELEMETRY без исключений', () => {
        const service = new SimulatorService();
        const telemetrySpy = jest.fn();
        service.onTelemetry(telemetrySpy);

        service.connect('ws://localhost:3000');
        const ws = MockWebSocket.instances[0];
        ws.emitOpen();

        ws.emitMessage({
            type: 'TELEMETRY',
            time: 12.5,
            powerPct: undefined,
            powerMW: null,
            pPrimMPa: Number.NaN,
            rcpStates: [true, false, true, true],
            scramActive: true,
        });

        expect(telemetrySpy).toHaveBeenCalledTimes(1);
        const mapped = telemetrySpy.mock.calls[0][0];
        expect(mapped.power).toBe(0);
        expect(mapped.powerMW).toBe(0);
        expect(mapped.primaryPressure).toBe(0);
        expect(mapped.rcpStates).toEqual([true, false, true, true]);
        expect(mapped.rcpCountActive).toBe(3);
        expect(mapped.scramActive).toBe(true);
        expect(mapped.isRealData).toBe(true);
    });

    test('переподключается после перезапуска сервера без сброса lastTelemetry и сразу доставляет новый пакет', () => {
        const service = new SimulatorService();
        const statuses = [];
        const received = [];

        service.onStatusChange((s) => statuses.push(s));
        service.onTelemetry((t) => received.push(t));

        service.connect('ws://localhost:3000');
        const ws1 = MockWebSocket.instances[0];
        ws1.emitOpen();
        ws1.emitMessage({
            type: 'TELEMETRY',
            time: 1.0,
            powerPct: 100.0,
            powerMW: 3200.0,
            pPrimMPa: 16.2,
            coreOutTempC: 328.9,
            coreInTempC: 298.2,
            deltaTC: 30.7,
            levelSgM: 2.4,
            pSecMPa: 7.0,
            electricMW: 1200,
            turbRpm: 3000,
            freqHz: 50.0,
            flowPrimKgS: 17600,
            levelPzrM: 8.5,
            rcpStates: [true, true, true, true],
            rcpCountActive: 4,
            rodPosActual: 0.7,
            rodPosTarget: 0.7,
            valveActual: 1.0,
            valveTarget: 1.0,
            boronPpm: 550,
            fuelTempC: 850,
            reactivityTotalPcm: 0,
        });

        expect(received).toHaveLength(1);

        // Имитация перезапуска сервера (разрыв соединения)
        ws1.emitClose();
        expect(service.status).toBe('disconnected');
        expect(service.lastTelemetry).not.toBeNull();
        expect(service.lastTelemetry.power).toBe(100);

        // Через 2 секунды должен открыться новый сокет
        jest.advanceTimersByTime(2000);
        expect(MockWebSocket.instances).toHaveLength(2);
        const ws2 = MockWebSocket.instances[1];
        ws2.emitOpen();
        expect(service.status).toBe('connected');

        // Первый же пакет после переподключения приходит немедленно
        ws2.emitMessage({
            type: 'TELEMETRY',
            time: 2.0,
            powerPct: 99.5,
            powerMW: 3184.0,
            pPrimMPa: 16.18,
            rcpStates: [true, false, true, true],
            rcpCountActive: 3,
        });

        expect(received).toHaveLength(2);
        expect(received[1].power).toBe(99.5);
        expect(received[1].rcpStates).toEqual([true, false, true, true]);
        expect(statuses).toEqual(['disconnected', 'connecting', 'connected', 'disconnected', 'connecting', 'connected']);
    });

    test('не переподключается после явного disconnect()', () => {
        const service = new SimulatorService();
        service.connect('ws://localhost:3000');
        const ws1 = MockWebSocket.instances[0];
        ws1.emitOpen();

        service.disconnect();
        jest.advanceTimersByTime(5000);
        expect(MockWebSocket.instances).toHaveLength(1);
        expect(service.status).toBe('disconnected');
    });

    test('считает фактическую частоту кадров (Гц) и выставляет stale при паузе > 500 мс', () => {
        const service = new SimulatorService();
        const qualities = [];
        service.onLinkQuality((q) => qualities.push(q));

        service.connect('ws://localhost:3000');
        const ws = MockWebSocket.instances[0];
        ws.emitOpen();

        // Отправляем 20 пакетов за 1 с с шагом 50 мс (~20 Гц)
        for (let i = 0; i < 20; i += 1) {
            ws.emitMessage({ type: 'TELEMETRY', time: i * 0.05, powerPct: 100 });
            jest.advanceTimersByTime(50);
        }

        // Публикация идёт по таймеру 250 мс (не на каждом из 20 пакетов)
        expect(qualities.length).toBeLessThan(10);
        const activeQuality = service.getLinkQuality();
        expect(activeQuality.hz).toBeGreaterThanOrEqual(19);
        expect(activeQuality.stale).toBe(false);
        expect(activeQuality.lastPacketAgeMs).toBeGreaterThan(0);

        // Имитация паузы > 500 мс без входящих пакетов
        jest.advanceTimersByTime(750);
        const staleQuality = service.getLinkQuality();
        expect(staleQuality.stale).toBe(true);
        expect(staleQuality.lastPacketAgeMs).toBeGreaterThan(500);

        // Приходит новый пакет — stale сбрасывается немедленно
        ws.emitMessage({ type: 'TELEMETRY', time: 2.0, powerPct: 99.8 });
        expect(service.getLinkQuality().stale).toBe(false);

        service.disconnect();
    });
});
