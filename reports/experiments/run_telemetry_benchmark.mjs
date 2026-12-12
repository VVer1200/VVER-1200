/**
 * Воспроизводимый эксплуатационный замер клиентской обработки (JSON.parse + нормализация)
 * и троттлинга (~70 мс) модуля simulatorService.js при реальном потоке телеметрии 20 Гц
 * от VVER_1200_Sim_Server.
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
const serverRoot = path.join(repoRoot, 'VVER_1200_Sim_Server');
const distEntry = path.join(serverRoot, 'dist', 'server.js');
const require = createRequire(import.meta.url);
const WebSocket = require(path.join(serverRoot, 'node_modules/ws'));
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

function stopServer(proc) {
  return new Promise((resolve) => {
    if (!proc || proc.exitCode !== null || proc.signalCode !== null) {
      resolve();
      return;
    }
    const forceTimer = setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore if already exited
      }
      resolve();
    }, 1000);

    proc.once('close', () => {
      clearTimeout(forceTimer);
      resolve();
    });

    try {
      proc.kill('SIGTERM');
    } catch {
      clearTimeout(forceTimer);
      resolve();
    }
  });
}

function startServer() {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(distEntry)) {
      reject(new Error(`Собранный файл не найден: ${distEntry}. Сначала выполните npm run build в VVER_1200_Sim_Server.`));
      return;
    }

    const proc = spawn(process.execPath, [distEntry], {
      cwd: serverRoot,
      env: { ...process.env, PORT: String(PORT) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdoutBuf = '';
    let stderrBuf = '';

    const cleanup = () => {
      clearTimeout(timer);
      proc.stdout.off('data', onStdout);
      proc.stderr.off('data', onStderr);
      proc.off('exit', onEarlyExit);
    };

    const onStdout = (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      if (stdoutBuf.includes('УСПЕШНО ЗАПУЩЕН')) {
        cleanup();
        resolve(proc);
      }
    };

    const onStderr = (chunk) => {
      stderrBuf += chunk.toString('utf8');
      process.stderr.write(chunk);
    };

    const onEarlyExit = (code) => {
      cleanup();
      reject(new Error(`Сервер завершился до готовности (code=${code}). stderr: ${stderrBuf}`));
    };

    const timer = setTimeout(async () => {
      cleanup();
      await stopServer(proc);
      reject(new Error(`Таймаут запуска dist/server.js на порту ${PORT}. stderr: ${stderrBuf}`));
    }, 5000);

    proc.stdout.on('data', onStdout);
    proc.stderr.on('data', onStderr);
    proc.once('exit', onEarlyExit);
  });
}

let serverProc = null;
const service = new SimulatorService();

try {
  serverProc = await startServer();

  const jsonParseAndHandleLatencyMs = [];
  const normalizeOnlyLatencyMs = [];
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
  service._handleTelemetry = (data) => {
    const tNorm0 = performance.now();
    origHandle(data);
    normalizeOnlyLatencyMs.push(Number((performance.now() - tNorm0).toFixed(4)));
  };

  let resolveDone;
  const donePromise = new Promise((resolve) => {
    resolveDone = resolve;
  });

  service.connect(`ws://localhost:${PORT}`);
  const origOnMessage = service.ws.onmessage;
  service.ws.onmessage = (event) => {
    const t0 = performance.now();
    if (totalFrames === 0) startWallMs = t0;
    if (prevWsTime !== null) {
      wsInterArrivalMs.push(Number((t0 - prevWsTime).toFixed(4)));
    }
    prevWsTime = t0;

    origOnMessage(event);

    const dtTotal = performance.now() - t0;
    jsonParseAndHandleLatencyMs.push(Number(dtTotal.toFixed(4)));
    totalFrames += 1;

    if (totalFrames >= TARGET_FRAMES) {
      endWallMs = performance.now();
      resolveDone();
    }
  };

  await donePromise;

  const durationSec = Number(((endWallMs - startWallMs) / 1000).toFixed(3));
  const actualWsHz = Number(((totalFrames - 1) / durationSec).toFixed(2));
  const actualUiHz = Number(((uiNotifications - 1) / durationSec).toFixed(2));
  const renderReductionPct = Number((((totalFrames - uiNotifications) / totalFrames) * 100).toFixed(2));

  const clientPipelineStats = stats(jsonParseAndHandleLatencyMs);
  const normalizeStats = stats(normalizeOnlyLatencyMs);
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
    methodology: 'Измеряется полное время клиентской обработки входящего WS-кадра в onmessage (JSON.parse + нормализация _handleTelemetry + проверка ламп + уведомление подписчиков UI), а также отдельно время чистой нормализации _handleTelemetry и интервалы прихода WS-кадров.',
    nfr: {
      metric: 'Client telemetry processing latency: JSON.parse + normalization + dispatch (ms)',
      thresholdMs: NFR_LATENCY_THRESHOLD_MS,
      measuredP95Ms: clientPipelineStats.p95,
      measuredMaxMs: clientPipelineStats.max,
      passed: clientPipelineStats.p95 <= NFR_LATENCY_THRESHOLD_MS && clientPipelineStats.max <= NFR_LATENCY_THRESHOLD_MS,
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
      clientPipelineLatencyMs: clientPipelineStats,
      processingLatencyMs: normalizeStats,
      wsInterArrivalMs: wsIntervalStats,
      uiNotifyIntervalMs: uiIntervalStats,
    },
    rawSamples: {
      clientPipelineLatencyMs: jsonParseAndHandleLatencyMs,
      processingLatencyMs: normalizeOnlyLatencyMs,
      wsInterArrivalMs,
      uiNotifyIntervalMs,
    },
  };

  const outPath = path.join(__dirname, 'telemetry_benchmark_raw.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('[BENCHMARK COMPLETE]', JSON.stringify({ nfr: report.nfr, summary: report.summary, stats: report.stats }, null, 2));
} finally {
  service.disconnect();
  await stopServer(serverProc);
}
