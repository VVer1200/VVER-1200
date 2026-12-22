// run_pz0104_07.mjs — реальные эксперименты производительности (Р1: AoS vs SoA, Р2: универсальная vs Float64Array.sort, Р3: профиль сквозного сценария, Р4: инженерное решение)
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const OUT_DIR = path.resolve('C:/Users/Полина/.gemini/antigravity/brain/8bbf94e2-f1ab-498b-95ee-08aed0b32360/scratch/lab_runs/pz0104_07');
fs.mkdirSync(OUT_DIR, { recursive: true });

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return {
    raw: arr.map(v => Number(v.toFixed(3))),
    median: Number(median(arr).toFixed(3)),
    min: Number(s[0].toFixed(3)),
    max: Number(s[s.length - 1].toFixed(3))
  };
}

// ---------- Р1: Организация данных (AoS vs SoA) на N = 500 000 кадров телеметрии ----------
const N1 = 500_000;
const memBeforeAoS = process.memoryUsage().heapUsed;
const aos = new Array(N1);
for (let i = 0; i < N1; i++) {
  aos[i] = {
    ts: 1700000000000 + i * 50,
    powerPct: 98.5 + (i % 40) * 0.05,
    pPrimMPa: 16.0 + (i % 20) * 0.02,
    tOutC: 328.0 + (i % 15) * 0.1,
    electricMW: 1180.0 + (i % 30) * 0.5,
    rodPos: 0.70,
    freq: 50.0
  };
}
const aosHeapMB = (process.memoryUsage().heapUsed - memBeforeAoS) / (1024 * 1024);

const memBeforeSoA = process.memoryUsage().heapUsed;
const soaTs = new Float64Array(N1);
const soaPower = new Float64Array(N1);
const soaPPrim = new Float64Array(N1);
const soaTOut = new Float64Array(N1);
const soaElec = new Float64Array(N1);
for (let i = 0; i < N1; i++) {
  soaTs[i] = aos[i].ts;
  soaPower[i] = aos[i].powerPct;
  soaPPrim[i] = aos[i].pPrimMPa;
  soaTOut[i] = aos[i].tOutC;
  soaElec[i] = aos[i].electricMW;
}
const soaBytesMB = (soaTs.byteLength + soaPower.byteLength + soaPPrim.byteLength + soaTOut.byteLength + soaElec.byteLength) / (1024 * 1024);
const soaHeapDeltaMB = Math.max(0, (process.memoryUsage().heapUsed - memBeforeSoA) / (1024 * 1024));

function sumAoS() {
  let s = 0;
  for (let i = 0; i < N1; i++) s += aos[i].powerPct;
  return s;
}
function sumSoA() {
  let s = 0;
  for (let i = 0; i < N1; i++) s += soaPower[i];
  return s;
}

// Прогрев
sumAoS(); sumAoS(); sumSoA(); sumSoA();

const aosTimes = [], soaTimes = [];
let aosSum = 0, soaSum = 0;
for (let r = 0; r < 5; r++) {
  let t0 = performance.now(); aosSum = sumAoS(); aosTimes.push(performance.now() - t0);
  t0 = performance.now(); soaSum = sumSoA(); soaTimes.push(performance.now() - t0);
}
const r1EquivDiff = Math.abs(aosSum - soaSum);

// ---------- Р2: Специализированное исполнение (Array.sort vs Float64Array.sort с подготовкой) ----------
const N2 = 200_000;
const baseKeys = new Array(N2);
let seed = 1234567;
for (let i = 0; i < N2; i++) {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  baseKeys[i] = seed % 1_000_000;
}

function runUniversalSort() {
  const copy = baseKeys.slice();
  const t0 = performance.now();
  copy.sort((a, b) => a - b);
  const dt = performance.now() - t0;
  return { dt, first: copy[0], last: copy[N2 - 1], mid: copy[N2 >> 1] };
}
function runTypedSort() {
  const tPrep0 = performance.now();
  const ta = Float64Array.from(baseKeys);
  const tPrep = performance.now() - tPrep0;

  const tSort0 = performance.now();
  ta.sort();
  const tSort = performance.now() - tSort0;

  const tBack0 = performance.now();
  const out = Array.from(ta);
  const tBack = performance.now() - tBack0;

  return {
    prepMs: tPrep + tBack,
    sortMs: tSort,
    totalMs: tPrep + tSort + tBack,
    first: out[0], last: out[N2 - 1], mid: out[N2 >> 1]
  };
}

// Прогрев
runUniversalSort(); runTypedSort();

const uniTimes = [], specSortTimes = [], specPrepTimes = [], specTotalTimes = [];
let uniCheck, specCheck;
for (let r = 0; r < 5; r++) {
  uniCheck = runUniversalSort();
  uniTimes.push(uniCheck.dt);
  specCheck = runTypedSort();
  specSortTimes.push(specCheck.sortMs);
  specPrepTimes.push(specCheck.prepMs);
  specTotalTimes.push(specCheck.totalMs);
}
const r2Equiv = (uniCheck.first === specCheck.first && uniCheck.last === specCheck.last && uniCheck.mid === specCheck.mid);

// ---------- Р3: Профиль сквозного сценария экспорта/анализа журнала телеметрии (50 000 кадров) ----------
const N3 = 50_000;
const ndjsonPath = path.join(OUT_DIR, 'telemetry_50k.ndjson');
{
  const lines = new Array(N3);
  for (let i = 0; i < N3; i++) {
    lines[i] = JSON.stringify({
      type: 'TELEMETRY',
      ts: 1700000000000 + i * 50,
      powerPct: Number((99.0 + (i % 25) * 0.1).toFixed(2)),
      pPrimMPa: Number((16.1 + (i % 10) * 0.03).toFixed(2)),
      electricMW: Number((1182.0 + (i % 20) * 0.4).toFixed(1)),
      lamps: i % 5000 === 0 ? { LAMP_POWER_WARN: true } : {}
    });
  }
  fs.writeFileSync(ndjsonPath, lines.join('\n'), 'utf8');
}
const fileSizeMB = Number((fs.statSync(ndjsonPath).size / (1024 * 1024)).toFixed(2));

function runEndToEndNaive() {
  const t0 = performance.now();
  const raw = fs.readFileSync(ndjsonPath, 'utf8');
  const tRead = performance.now() - t0;

  const t1 = performance.now();
  const lines = raw.split('\n');
  const powers = new Float64Array(lines.length);
  let alarms = 0;
  for (let i = 0; i < lines.length; i++) {
    const obj = JSON.parse(lines[i]);
    powers[i] = typeof obj.powerPct === 'number' ? obj.powerPct : 0;
    if (obj.lamps && obj.lamps.LAMP_POWER_WARN) alarms++;
  }
  const tParse = performance.now() - t1;

  const t2 = performance.now();
  powers.sort();
  const p50 = powers[Math.floor(powers.length * 0.5)];
  const p95 = powers[Math.floor(powers.length * 0.95)];
  const tAgg = performance.now() - t2;

  const t3 = performance.now();
  const summary = JSON.stringify({ count: powers.length, alarms, p50, p95 });
  fs.writeFileSync(path.join(OUT_DIR, 'summary_naive.json'), summary, 'utf8');
  const tWrite = performance.now() - t3;

  return {
    totalMs: tRead + tParse + tAgg + tWrite,
    readMs: tRead, parseMs: tParse, aggMs: tAgg, writeMs: tWrite,
    count: powers.length, alarms, p50, p95
  };
}

// Р4: Инженерное решение — оптимизация узкого места (JSON.parse каждого кадра -> бинарный/плотный TSV/CSV парсер без аллокации 50k объектов)
const csvPath = path.join(OUT_DIR, 'telemetry_50k.csv');
{
  const lines = new Array(N3);
  for (let i = 0; i < N3; i++) {
    lines[i] = `${1700000000000 + i * 50},${(99.0 + (i % 25) * 0.1).toFixed(2)},${(16.1 + (i % 10) * 0.03).toFixed(2)},${(1182.0 + (i % 20) * 0.4).toFixed(1)},${i % 5000 === 0 ? 1 : 0}`;
  }
  fs.writeFileSync(csvPath, lines.join('\n'), 'utf8');
}

function runEndToEndOptimized() {
  const t0 = performance.now();
  const raw = fs.readFileSync(csvPath, 'utf8');
  const tRead = performance.now() - t0;

  const t1 = performance.now();
  const lines = raw.split('\n');
  const powers = new Float64Array(lines.length);
  let alarms = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const c1 = line.indexOf(',');
    const c2 = line.indexOf(',', c1 + 1);
    powers[i] = parseFloat(line.slice(c1 + 1, c2));
    if (line.charCodeAt(line.length - 1) === 49) alarms++;
  }
  const tParse = performance.now() - t1;

  const t2 = performance.now();
  powers.sort();
  const p50 = powers[Math.floor(powers.length * 0.5)];
  const p95 = powers[Math.floor(powers.length * 0.95)];
  const tAgg = performance.now() - t2;

  const t3 = performance.now();
  const summary = JSON.stringify({ count: powers.length, alarms, p50, p95 });
  fs.writeFileSync(path.join(OUT_DIR, 'summary_opt.json'), summary, 'utf8');
  const tWrite = performance.now() - t3;

  return {
    totalMs: tRead + tParse + tAgg + tWrite,
    readMs: tRead, parseMs: tParse, aggMs: tAgg, writeMs: tWrite,
    count: powers.length, alarms, p50, p95
  };
}

// Прогрев
runEndToEndNaive(); runEndToEndOptimized();

const naiveRuns = [], optRuns = [];
for (let r = 0; r < 5; r++) {
  naiveRuns.push(runEndToEndNaive());
  optRuns.push(runEndToEndOptimized());
}

const r4Equiv = (
  naiveRuns[0].count === optRuns[0].count &&
  naiveRuns[0].alarms === optRuns[0].alarms &&
  naiveRuns[0].p50 === optRuns[0].p50 &&
  naiveRuns[0].p95 === optRuns[0].p95
);

const out = {
  nodeVersion: process.version,
  r1: {
    N: N1,
    aosSum: Number(aosSum.toFixed(4)),
    soaSum: Number(soaSum.toFixed(4)),
    equivDiff: r1EquivDiff,
    aos: stats(aosTimes),
    soa: stats(soaTimes),
    aosHeapMB: Number(aosHeapMB.toFixed(2)),
    soaTypedBytesMB: Number(soaBytesMB.toFixed(2)),
    soaFieldBytesMB: Number((soaPower.byteLength / (1024 * 1024)).toFixed(2))
  },
  r2: {
    N: N2,
    equiv: r2Equiv,
    universal: stats(uniTimes),
    specializedSortOnly: stats(specSortTimes),
    specializedPrepOverhead: stats(specPrepTimes),
    specializedTotal: stats(specTotalTimes)
  },
  r3: {
    N: N3,
    fileSizeMB,
    total: stats(naiveRuns.map(x => x.totalMs)),
    read: stats(naiveRuns.map(x => x.readMs)),
    parse: stats(naiveRuns.map(x => x.parseMs)),
    agg: stats(naiveRuns.map(x => x.aggMs)),
    write: stats(naiveRuns.map(x => x.writeMs)),
    sampleCheck: { count: naiveRuns[0].count, alarms: naiveRuns[0].alarms, p50: naiveRuns[0].p50, p95: naiveRuns[0].p95 }
  },
  r4: {
    equiv: r4Equiv,
    csvSizeMB: Number((fs.statSync(csvPath).size / (1024 * 1024)).toFixed(2)),
    total: stats(optRuns.map(x => x.totalMs)),
    read: stats(optRuns.map(x => x.readMs)),
    parse: stats(optRuns.map(x => x.parseMs)),
    agg: stats(optRuns.map(x => x.aggMs)),
    write: stats(optRuns.map(x => x.writeMs)),
    sampleCheck: { count: optRuns[0].count, alarms: optRuns[0].alarms, p50: optRuns[0].p50, p95: optRuns[0].p95 }
  }
};

fs.writeFileSync(path.join(OUT_DIR, 'pz0104_07_results.json'), JSON.stringify(out, null, 2), 'utf8');
console.log(JSON.stringify(out, null, 2));
