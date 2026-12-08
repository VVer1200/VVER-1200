/**
 * Воспроизводимый эксплуатационный замер задержки доставки и троттлинга (~70 мс)
 * модуля simulatorService.js при реальном потоке телеметрии 20 Гц от VVER_1200_Sim_Server.
 *
 * Запуск: node reports/experiments/run_telemetry_benchmark.mjs
 * Выход:  reports/experiments/telemetry_benchmark_raw.json
 */
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const require = createRequire(import.meta.url);
const WebSocket = require(path.join(repoRoot, 'VVER_1200_Sim_Server/node_modules/ws'));
global.WebSocket = WebSocket;

const serviceUrl = pathToFileURL(
  path.join(repoRoot, 'power-unit-operator-simulator/src/services/simulatorService.js')
).href;
const { SimulatorService } = await import(serviceUrl);

const PORT = 3124;
const TARGET_FRAMES = 200; // ~10 секунд реального потока 20 Гц
const NFR_LATENCY_THRESHOLD_MS = 15.0;

function stats(arr) {
  if (arr.length === 0) return { count: 0, min: 0, mean: 0, median: 0, p95: 0, p99: 0, max: 0 };
  const sorted = [...arr].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
  return {
    count: sorted.length,
    min: Number(sorted[0].toFixed(4)),
    mean: Number((sum / sorted.length).toFixed(4)),
    median: Number(pct(50).toFixed(4)),
    p95: Number(pct(95).toFixed(4)),
    p99: Number(pct(99).toFixed(4)),
    max: Number(sorted[sorted.length - 1].toFixed(4)),
  };
}

function startServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ['dist/server.js'], {
      cwd: path.join(repoRoot, 'VVER_1200_Sim_Server'),
      env: { ...process.env, PORT: String(PORT) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timer = setTimeout(() => reject(new Error('Server start timeout')), 10000);
    proc.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('УСПЕШНО ЗАПУЩЕН')) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr.on('data', (chunk) => process.stderr.write(chunk));
  });
}

let serverProc = null;
const service = new SimulatorService();

try {
  serverProc = await startServer();

  const frameProcessingLatencyMs = [];
  const wsInterArrivalMs = [];
  const uiNotifyIntervalMs = [];

  let prevWsTime = null;
  let prevUiTime = null;
  let totalFrames = 0;
  let uiNotifications = 0;
  let startWallMs = 0;
  let endWallMs = 0;

  service.onTelemetry(() => {
    const now = performance.now();
    uiNotifications += 1;
    if (prevUiTime !== null) {
      uiNotifyIntervalMs.push(Number((now - prevUiTime).toFixed(4)));
    }
    prevUiTime = now;
  });

  const origHandle = service._handleTelemetry.bind(service);
  const donePromise = new Promise((resolve) => {
    service._handleTelemetry = (data) => {
      const t0 = performance.now();
      if (totalFrames === 0) startWallMs = t0;
      if (prevWsTime !== null) {
        wsInterArrivalMs.push(Number((t0 - prevWsTime).toFixed(4)));
      }
      prevWsTime = t0;

      origHandle(data);

      const dt = performance.now() - t0;
      frameProcessingLatencyMs.push(Number(dt.toFixed(4)));
      totalFrames += 1;

      if (totalFrames >= TARGET_FRAMES) {
        endWallMs = performance.now();
        resolve();
      }
    };
  });

  service.connect(`ws://localhost:${PORT}`);
  await donePromise;

  const durationSec = Number(((endWallMs - startWallMs) / 1000).toFixed(3));
  const actualWsHz = Number(((totalFrames - 1) / durationSec).toFixed(2));
  const actualUiHz = Number(((uiNotifications - 1) / durationSec).toFixed(2));
  const renderReductionPct = Number((((totalFrames - uiNotifications) / totalFrames) * 100).toFixed(2));

  const latencyStats = stats(frameProcessingLatencyMs);
  const wsIntervalStats = stats(wsInterArrivalMs);
  const uiIntervalStats = stats(uiNotifyIntervalMs);

  const report = {
    timestamp: new Date().toISOString(),
    environment: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      serverTickMs: 50,
      targetStreamHz: 20,
      clientThrottleMs: 70,
    },
    nfr: {
      metric: 'Client telemetry delivery & normalization latency (ms)',
      thresholdMs: NFR_LATENCY_THRESHOLD_MS,
      measuredP95Ms: latencyStats.p95,
      measuredMaxMs: latencyStats.max,
      passed: latencyStats.p95 <= NFR_LATENCY_THRESHOLD_MS && latencyStats.max <= NFR_LATENCY_THRESHOLD_MS,
    },
    summary: {
      totalFrames,
      uiNotifications,
      durationSec,
      actualWsHz,
      actualUiHz,
      renderReductionPct,
    },
    stats: {
      processingLatencyMs: latencyStats,
      wsInterArrivalMs: wsIntervalStats,
      uiNotifyIntervalMs: uiIntervalStats,
    },
    rawSamples: {
      processingLatencyMs: frameProcessingLatencyMs,
      wsInterArrivalMs,
      uiNotifyIntervalMs,
    },
  };

  const outPath = path.join(__dirname, 'telemetry_benchmark_raw.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('[BENCHMARK COMPLETE]', JSON.stringify({ nfr: report.nfr, summary: report.summary, stats: report.stats }, null, 2));
} finally {
  service.disconnect();
  if (serverProc) {
    serverProc.kill();
  }
}
