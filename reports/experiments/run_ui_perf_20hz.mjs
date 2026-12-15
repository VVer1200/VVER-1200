/**
 * Воспроизводимый замер нагрузки CPU браузера и FPS рендера (Chrome DevTools Protocol / Performance)
 * для веб-пульта power-unit-operator-simulator (build/) при реальном потоке телеметрии 20 Гц
 * от сервера VVER_1200_Sim_Server.
 *
 * Запуск:
 *   node reports/experiments/run_ui_perf_20hz.mjs
 *
 * Результат сохраняется в:
 *   reports/experiments/ui_perf_20hz.json
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const SERVER_ENTRY = path.join(ROOT_DIR, 'VVER_1200_Sim_Server', 'dist', 'server.js');
const BUILD_DIR = path.join(ROOT_DIR, 'power-unit-operator-simulator', 'build');
const OUTPUT_PATH = path.join(__dirname, 'ui_perf_20hz.json');

const SIM_PORT = 3000;
const UI_PORT = 3001;
const CDP_PORT = 9222;
const RUN_DURATION_MS = 10_000;
const WARMUP_MS = 2_000;
const NOMINAL_RUNS = 3;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8',
};

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function findChromeBinary() {
    const candidates = [
        process.env.CHROME_PATH,
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
    ].filter(Boolean);
    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }
    throw new Error('Не найден установленный Chromium/Chrome браузер. Задайте CHROME_PATH.');
}

function startStaticServer(buildDir, port) {
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            const urlPath = (req.url || '/').split('?')[0];
            let filePath = path.join(buildDir, urlPath === '/' ? 'index.html' : urlPath);
            if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
                filePath = path.join(buildDir, 'index.html');
            }
            const ext = path.extname(filePath).toLowerCase();
            res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
            fs.createReadStream(filePath).pipe(res);
        });
        server.on('error', reject);
        server.listen(port, '127.0.0.1', () => resolve(server));
    });
}

async function waitForHttpOk(url, timeoutMs = 15_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            const res = await fetch(url);
            if (res.ok) return await res.json();
        } catch {
            // retry
        }
        await sleep(200);
    }
    throw new Error(`Таймаут ожидания ${url}`);
}

class CdpClient {
    constructor(wsUrl) {
        this.wsUrl = wsUrl;
        this.ws = null;
        this.nextId = 1;
        this.pending = new Map();
        this.eventListeners = new Map();
    }

    async connect() {
        await new Promise((resolve, reject) => {
            this.ws = new WebSocket(this.wsUrl);
            this.ws.addEventListener('open', resolve, { once: true });
            this.ws.addEventListener('error', reject, { once: true });
            this.ws.addEventListener('message', (event) => {
                const msg = JSON.parse(String(event.data));
                if (msg.id && this.pending.has(msg.id)) {
                    const { resolve: res, reject: rej } = this.pending.get(msg.id);
                    this.pending.delete(msg.id);
                    if (msg.error) rej(new Error(msg.error.message));
                    else res(msg.result);
                } else if (msg.method) {
                    const list = this.eventListeners.get(msg.method) || [];
                    for (const fn of list) fn(msg.params);
                }
            });
        });
    }

    send(method, params = {}) {
        return new Promise((resolve, reject) => {
            const id = this.nextId++;
            this.pending.set(id, { resolve, reject });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }

    on(method, fn) {
        if (!this.eventListeners.has(method)) this.eventListeners.set(method, []);
        this.eventListeners.get(method).push(fn);
    }

    async evalExpr(expression) {
        const res = await this.send('Runtime.evaluate', {
            expression,
            awaitPromise: true,
            returnByValue: true,
        });
        if (res.exceptionDetails) {
            throw new Error(`JS error in page: ${res.exceptionDetails.text}`);
        }
        return res.result?.value;
    }

    close() {
        if (this.ws) this.ws.close();
    }
}

function metricsToMap(metricsResult) {
    const out = {};
    for (const item of metricsResult.metrics || []) {
        out[item.name] = item.value;
    }
    return out;
}

function percentile(sorted, p) {
    if (!sorted.length) return 0;
    const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
    return sorted[idx];
}

function median(values) {
    const s = [...values].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function round(n, digits = 2) {
    return Number(n.toFixed(digits));
}

async function measureWindow(cdp, wsUrl, durationMs, label) {
    let wsTelemetryFrames = 0;
    const probeWs = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
        probeWs.addEventListener('open', resolve, { once: true });
        probeWs.addEventListener('error', reject, { once: true });
    });
    probeWs.addEventListener('message', (ev) => {
        try {
            const parsed = JSON.parse(String(ev.data));
            if (parsed.type === 'TELEMETRY') wsTelemetryFrames += 1;
        } catch {
            // ignore
        }
    });

    const beforeMetrics = metricsToMap(await cdp.send('Performance.getMetrics'));
    const wallStart = performance.now();

    const rafStats = await cdp.evalExpr(`
        new Promise((resolve) => {
            const deltas = [];
            let longTaskCount = 0;
            let longTaskTotalMs = 0;
            let observer = null;
            if (typeof PerformanceObserver !== 'undefined') {
                try {
                    observer = new PerformanceObserver((list) => {
                        for (const entry of list.getEntries()) {
                            longTaskCount += 1;
                            longTaskTotalMs += entry.duration;
                        }
                    });
                    observer.observe({ type: 'longtask', buffered: false });
                } catch {}
            }
            const start = performance.now();
            let prev = start;
            function tick(now) {
                if (now > prev) deltas.push(now - prev);
                prev = now;
                if (now - start >= ${durationMs}) {
                    if (observer) observer.disconnect();
                    const alarmPills = document.querySelectorAll('.alarm-pill').length;
                    const modelConnected = document.body.innerText.includes('МОДЕЛЬ ПОДКЛЮЧЕНА');
                    const powerReadout = document.querySelector('.console-live-readout b')?.textContent || '';
                    resolve({
                        elapsedMs: now - start,
                        deltas,
                        longTaskCount,
                        longTaskTotalMs,
                        alarmPills,
                        modelConnected,
                        powerReadout,
                    });
                    return;
                }
                requestAnimationFrame(tick);
            }
            requestAnimationFrame(tick);
        })
    `);

    const wallElapsedMs = performance.now() - wallStart;
    const afterMetrics = metricsToMap(await cdp.send('Performance.getMetrics'));
    probeWs.close();

    const elapsedSec = wallElapsedMs / 1000;
    const taskDeltaSec = (afterMetrics.TaskDuration || 0) - (beforeMetrics.TaskDuration || 0);
    const scriptDeltaSec = (afterMetrics.ScriptDuration || 0) - (beforeMetrics.ScriptDuration || 0);
    const layoutDeltaSec = (afterMetrics.LayoutDuration || 0) - (beforeMetrics.LayoutDuration || 0);
    const styleDeltaSec = (afterMetrics.RecalcStyleDuration || 0) - (beforeMetrics.RecalcStyleDuration || 0);

    const sortedDeltas = [...rafStats.deltas].sort((a, b) => a - b);
    const jankOver33ms = sortedDeltas.filter((d) => d > 33.34).length;

    return {
        label,
        durationSec: round(elapsedSec, 3),
        wsTelemetryFrames,
        wsActualHz: round(wsTelemetryFrames / elapsedSec, 2),
        modelConnected: rafStats.modelConnected,
        alarmPillsVisible: rafStats.alarmPills,
        powerReadout: rafStats.powerReadout,
        cpu: {
            mainThreadTaskMs: round(taskDeltaSec * 1000, 2),
            mainThreadCpuPct: round((taskDeltaSec / elapsedSec) * 100, 2),
            scriptMs: round(scriptDeltaSec * 1000, 2),
            scriptCpuPct: round((scriptDeltaSec / elapsedSec) * 100, 2),
            layoutAndStyleMs: round((layoutDeltaSec + styleDeltaSec) * 1000, 2),
            layoutAndStyleCpuPct: round(((layoutDeltaSec + styleDeltaSec) / elapsedSec) * 100, 2),
        },
        render: {
            frames: rafStats.deltas.length,
            avgFps: round(rafStats.deltas.length / (rafStats.elapsedMs / 1000), 2),
            medianFrameMs: round(percentile(sortedDeltas, 50), 2),
            p95FrameMs: round(percentile(sortedDeltas, 95), 2),
            maxFrameMs: round(sortedDeltas[sortedDeltas.length - 1] || 0, 2),
            jankFramesOver33ms: jankOver33ms,
            longTaskCount: rafStats.longTaskCount,
            longTaskTotalMs: round(rafStats.longTaskTotalMs, 2),
            layoutCountDelta: (afterMetrics.LayoutCount || 0) - (beforeMetrics.LayoutCount || 0),
            recalcStyleCountDelta: (afterMetrics.RecalcStyleCount || 0) - (beforeMetrics.RecalcStyleCount || 0),
        },
        memory: {
            jsHeapBeforeMB: round((beforeMetrics.JSHeapUsedSize || 0) / (1024 * 1024), 2),
            jsHeapAfterMB: round((afterMetrics.JSHeapUsedSize || 0) / (1024 * 1024), 2),
            jsHeapDeltaKB: round(((afterMetrics.JSHeapUsedSize || 0) - (beforeMetrics.JSHeapUsedSize || 0)) / 1024, 2),
            domNodesBefore: beforeMetrics.Nodes || 0,
            domNodesAfter: afterMetrics.Nodes || 0,
        },
    };
}

async function main() {
    if (!fs.existsSync(SERVER_ENTRY)) {
        throw new Error(`Сначала соберите сервер: cd VVER_1200_Sim_Server && npm run build (${SERVER_ENTRY})`);
    }
    if (!fs.existsSync(path.join(BUILD_DIR, 'index.html'))) {
        throw new Error(`Сначала соберите фронтенд: cd power-unit-operator-simulator && npm run build (${BUILD_DIR})`);
    }

    const chromeBin = findChromeBinary();
    const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'vver1200-cdp-'));

    const simProc = spawn(process.execPath, [SERVER_ENTRY], {
        cwd: path.join(ROOT_DIR, 'VVER_1200_Sim_Server'),
        env: { ...process.env, PORT: String(SIM_PORT), NODE_ENV: 'production' },
        stdio: 'ignore',
    });

    let staticServer = null;
    let chromeProc = null;
    let cdp = null;

    try {
        await waitForHttpOk(`http://127.0.0.1:${SIM_PORT}/api/status`);
        staticServer = await startStaticServer(BUILD_DIR, UI_PORT);

        chromeProc = spawn(
            chromeBin,
            [
                '--headless=new',
                `--remote-debugging-port=${CDP_PORT}`,
                '--window-size=1440,900',
                '--no-first-run',
                '--no-default-browser-check',
                '--disable-background-timer-throttling',
                '--disable-renderer-backgrounding',
                `--user-data-dir=${tmpProfile}`,
                'about:blank',
            ],
            { stdio: 'ignore' }
        );

        const versionInfo = await waitForHttpOk(`http://127.0.0.1:${CDP_PORT}/json/version`);
        const targets = await waitForHttpOk(`http://127.0.0.1:${CDP_PORT}/json/list`);
        const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
        if (!pageTarget?.webSocketDebuggerUrl) {
            throw new Error('Не найден page-таргет Chrome DevTools Protocol');
        }

        cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
        await cdp.connect();
        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');
        await cdp.send('Performance.enable', { timeDomain: 'timeTicks' });

        await cdp.send('Page.navigate', { url: `http://127.0.0.1:${UI_PORT}/` });
        await sleep(2000);

        // Переходим в раздел «Мониторинг» (LiveMonitorPage: PlantMimic + 6 TelemetryCard + AnnunciatorPanel)
        const clickedMonitor = await cdp.evalExpr(`
            (() => {
                const buttons = Array.from(document.querySelectorAll('aside.sidebar nav button'));
                const btn = buttons.find((b) => b.textContent && b.textContent.includes('Мониторинг'));
                if (!btn) return false;
                btn.click();
                return true;
            })()
        `);
        if (!clickedMonitor) {
            throw new Error('Не удалось переключиться на страницу «Мониторинг»');
        }

        await sleep(WARMUP_MS);

        const runs = [];
        for (let i = 1; i <= NOMINAL_RUNS; i++) {
            const res = await measureWindow(cdp, `ws://127.0.0.1:${SIM_PORT}`, RUN_DURATION_MS, `nominal_run_${i}`);
            runs.push(res);
        }

        // Вводим аварийное воздействие: Отключение ГЦН-2 (TOGGLE_RCP index=1 value=false)
        await fetch(`http://127.0.0.1:${SIM_PORT}/api/command`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'TOGGLE_RCP', index: 1, value: false }),
        });
        await sleep(1000);

        const faultRun = await measureWindow(
            cdp,
            `ws://127.0.0.1:${SIM_PORT}`,
            RUN_DURATION_MS,
            'fault_rcp2_trip_run'
        );

        const nominalCpus = runs.map((r) => r.cpu.mainThreadCpuPct);
        const nominalFps = runs.map((r) => r.render.avgFps);
        const nominalWsHz = runs.map((r) => r.wsActualHz);

        const report = {
            generatedAt: new Date().toISOString(),
            environment: {
                os: `${os.type()} ${os.release()} (${os.arch()})`,
                cpuModel: os.cpus()[0]?.model?.trim() || 'unknown',
                logicalCores: os.cpus().length,
                nodeVersion: process.version,
                browser: versionInfo.Browser,
                viewport: '1440x900',
                bundle: 'power-unit-operator-simulator/build (production)',
                pageTested: 'LiveMonitorPage (PlantMimic + 6 TelemetryCard + AnnunciatorPanel)',
                telemetryRateTargetHz: 20,
                clientThrottleMs: 70,
            },
            nfrThreshold: {
                maxCpuPct: 25,
                minFps: 30,
            },
            summary: {
                nominalMedianMainThreadCpuPct: round(median(nominalCpus), 2),
                nominalMaxMainThreadCpuPct: round(Math.max(...nominalCpus), 2),
                nominalMedianFps: round(median(nominalFps), 2),
                nominalMinFps: round(Math.min(...nominalFps), 2),
                nominalMedianWsHz: round(median(nominalWsHz), 2),
                faultRcp2MainThreadCpuPct: faultRun.cpu.mainThreadCpuPct,
                faultRcp2Fps: faultRun.render.avgFps,
                faultRcp2AlarmPills: faultRun.alarmPillsVisible,
                cpuThresholdPass:
                    Math.max(...nominalCpus, faultRun.cpu.mainThreadCpuPct) <= 25,
                fpsPass: Math.min(...nominalFps, faultRun.render.avgFps) >= 30,
            },
            runs: [...runs, faultRun],
        };

        fs.writeFileSync(OUTPUT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
        console.log(JSON.stringify(report.summary, null, 2));
        console.log(`Saved full benchmark results to ${OUTPUT_PATH}`);
    } finally {
        if (cdp) cdp.close();
        if (chromeProc && !chromeProc.killed) chromeProc.kill('SIGTERM');
        if (staticServer) staticServer.close();
        if (simProc && !simProc.killed) simProc.kill('SIGTERM');
        await sleep(500);
        try {
            fs.rmSync(tmpProfile, { recursive: true, force: true });
        } catch {
            // ignore Windows file lock on temp dir cleanup
        }
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
