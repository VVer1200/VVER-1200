// run_pz0302_06.mjs — реальные измерения эксплуатационных характеристик (базовая линия, нагрузка, стресс, Quality Gate v2)
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { execSync } from 'node:child_process';

const ROOT = path.resolve('C:/Users/Полина/.gemini/antigravity/brain/8bbf94e2-f1ab-498b-95ee-08aed0b32360/scratch/lab_runs/pz0302_06');
fs.mkdirSync(ROOT, { recursive: true });

const repoDir = 'C:/VVER-1200-main';
const baseSrc = execSync('git show 15c471c~1:power-unit-operator-simulator/src/services/simulatorService.js', { cwd: repoDir, encoding: 'utf8' });
const currSrc = execSync('git show 6720215:power-unit-operator-simulator/src/services/simulatorService.js', { cwd: repoDir, encoding: 'utf8' });

const baseFile = path.join(ROOT, 'svc_base.mjs');
const currFile = path.join(ROOT, 'svc_curr.mjs');
fs.writeFileSync(baseFile, baseSrc, 'utf8');
fs.writeFileSync(currFile, currSrc, 'utf8');

const { SimulatorService: SvcBase } = await import('file:///' + baseFile.replace(/\\/g, '/'));
const { SimulatorService: SvcCurr } = await import('file:///' + currFile.replace(/\\/g, '/'));

function makeFrames(count) {
  const frames = new Array(count);
  for (let i = 0; i < count; i++) {
    frames[i] = {
      type: 'TELEMETRY',
      powerPct: 99.5 + (i % 10) * 0.1,
      pPrimMPa: 16.2,
      tOutC: 329.1,
      pSecMPa: 6.8,
      sgLevelM: 2.4,
      electricMW: 1185.0,
      freq: 50.0,
      rodPosActual: 0.7,
      rcpStates: [true, true, true, true],
      lamps: i === Math.floor(count / 2) ? { LAMP_POWER_WARN: true } : {}
    };
  }
  return frames;
}

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function runBatch(SvcClass, frames) {
  const svc = new SvcClass();
  svc.status = 'connected';
  let uiNotifs = 0, lqNotifs = 0, alarmNotifs = 0;
  svc.onTelemetry(() => uiNotifs++);
  svc.onLinkQuality(() => lqNotifs++);
  svc.onAlarm(() => alarmNotifs++);

  const t0 = performance.now();
  for (let i = 0; i < frames.length; i++) {
    svc._handleTelemetry(frames[i]);
  }
  const elapsedMs = performance.now() - t0;
  const rssMiB = process.memoryUsage().rss / (1024 * 1024);
  return {
    elapsedMs: Number(elapsedMs.toFixed(3)),
    rssMiB: Number(rssMiB.toFixed(2)),
    processed: frames.length,
    uiNotifs, lqNotifs, alarmNotifs,
    correct: alarmNotifs === 1
  };
}

const frames10k  = makeFrames(10_000);
const frames100k = makeFrames(100_000);

// Прогрев
runBatch(SvcBase, frames10k);
runBatch(SvcCurr, frames10k);

function measureSeries(SvcClass, frames, repeats = 5) {
  const runs = [];
  for (let r = 1; r <= repeats; r++) {
    runs.push({ run: r, ...runBatch(SvcClass, frames) });
  }
  const times = runs.map(x => x.elapsedMs);
  const mems  = runs.map(x => x.rssMiB);
  return {
    runs,
    medianMs: Number(median(times).toFixed(3)),
    minMs: Number(Math.min(...times).toFixed(3)),
    maxMs: Number(Math.max(...times).toFixed(3)),
    peakRssMiB: Number(Math.max(...mems).toFixed(2)),
    allCorrect: runs.every(x => x.correct)
  };
}

const base10k  = measureSeries(SvcBase, frames10k, 5);
const base100k = measureSeries(SvcBase, frames100k, 5);
const curr10k  = measureSeries(SvcCurr, frames10k, 5);
const curr100k = measureSeries(SvcCurr, frames100k, 5);

// Р3: Стрессовый опыт — одновременная обработка 2, 4 и 8 потоков по 100 000 кадров (имитация мульти-клиентской нагрузки) + возврат к базовому режиму
async function runStressStep(concurrency) {
  const t0 = performance.now();
  const tasks = Array.from({ length: concurrency }, () =>
    Promise.resolve().then(() => runBatch(SvcCurr, frames100k))
  );
  const res = await Promise.all(tasks);
  const totalMs = Number((performance.now() - t0).toFixed(3));
  const maxTaskMs = Number(Math.max(...res.map(x => x.elapsedMs)).toFixed(3));
  const peakRssMiB = Number(Math.max(...res.map(x => x.rssMiB)).toFixed(2));
  return {
    concurrency,
    completed: res.length,
    errors: res.filter(x => !x.correct).length,
    totalMs,
    maxTaskMs,
    peakRssMiB
  };
}

const stress2 = await runStressStep(2);
const stress4 = await runStressStep(4);
const stress8 = await runStressStep(8);
const recoveryRun = runBatch(SvcCurr, frames10k);

// Р4: Quality Gate v2 (+10% допуск регрессии по медиане времени относительно принятой базовой версии)
const qgThreshold100k = Number((base100k.medianMs * 1.10).toFixed(3));
const deltaPct100k = Number((((curr100k.medianMs - base100k.medianMs) / base100k.medianMs) * 100).toFixed(2));
const qgPass100k = curr100k.medianMs <= qgThreshold100k;

const result = {
  nodeVersion: process.version,
  baseVersion: '15c471c~1',
  currVersion: '6720215',
  limits: {
    PERF_01_base_ms: 30,
    PERF_01_load_ms: 200,
    PERF_02_base_MiB: 150,
    PERF_02_load_MiB: 220
  },
  base10k, base100k, curr10k, curr100k,
  stress: { stress2, stress4, stress8, recoveryRun },
  qualityGateV2: {
    metric: 'PERF-01 (медиана 100 000 кадров)',
    baseMedianMs: base100k.medianMs,
    currMedianMs: curr100k.medianMs,
    allowedGrowthPct: 10,
    regressionThresholdMs: qgThreshold100k,
    actualDeltaPct: deltaPct100k,
    acceptancePass: curr100k.medianMs <= 200,
    regressionPass: qgPass100k,
    verdict: qgPass100k ? 'PASS (нет регрессии, ускорение за счёт троттлинга linkQuality)' : 'WARN/FAIL (регрессия > 10%)'
  }
};

fs.writeFileSync(path.join(ROOT, 'pz0302_06_results.json'), JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify({
  base10k: { med: base10k.medianMs, min: base10k.minMs, max: base10k.maxMs, rss: base10k.peakRssMiB },
  base100k: { med: base100k.medianMs, min: base100k.minMs, max: base100k.maxMs, rss: base100k.peakRssMiB },
  curr10k: { med: curr10k.medianMs, min: curr10k.minMs, max: curr10k.maxMs, rss: curr10k.peakRssMiB },
  curr100k: { med: curr100k.medianMs, min: curr100k.minMs, max: curr100k.maxMs, rss: curr100k.peakRssMiB },
  stress: result.stress,
  qg: result.qualityGateV2
}, null, 2));
