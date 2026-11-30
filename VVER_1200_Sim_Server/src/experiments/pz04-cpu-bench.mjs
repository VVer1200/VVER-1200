import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SteamTables } from '../../dist/core/steam-tables.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const N_STEPS = 2_000_000;

function computeThermoSample(i) {
  const T_K = 570.0 + (i % 60) * 0.5;
  const P_Pa = 15.5e6 + (i % 40) * 50_000;
  let acc = 0;
  for (let k = 0; k < 40; k++) {
    const rho = SteamTables.rho_water(T_K + k * 0.2, P_Pa);
    const cp = SteamTables.cp_water(T_K + k * 0.2, P_Pa);
    const beta = SteamTables.beta_expansion(T_K + k * 0.2);
    acc += (rho * 1e-3) + (cp * 1e-4) + beta;
  }
  return acc;
}

function runSequential(n) {
  let total = 0;
  for (let i = 0; i < n; i++) {
    total += computeThermoSample(i);
  }
  return total;
}

function runParallel(n, p) {
  return new Promise((resolve, reject) => {
    const chunk = Math.ceil(n / p);
    let done = 0;
    let total = 0;
    for (let w = 0; w < p; w++) {
      const start = w * chunk;
      const end = Math.min(start + chunk, n);
      if (start >= end) {
        done++;
        if (done === p) resolve(total);
        continue;
      }
      const worker = new Worker(__filename, { workerData: { start, end } });
      worker.on('message', (partSum) => {
        total += partSum;
        done++;
        if (done === p) resolve(total);
      });
      worker.on('error', reject);
    }
  });
}

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const min = s[0];
  const max = s[s.length - 1];
  const median = s[Math.floor(s.length / 2)];
  return { min, median, max, spreadPct: ((max - min) / median) * 100 };
}

if (!isMainThread) {
  let part = 0;
  for (let i = workerData.start; i < workerData.end; i++) {
    part += computeThermoSample(i);
  }
  parentPort.postMessage(part);
} else {
  const pList = [2, 4, 8, os.cpus().length];
  const refSeq = runSequential(N_STEPS);
  const refPar = await runParallel(N_STEPS, 4);
  const diff = Math.abs(refSeq - refPar);
  if (diff > 1e-4) throw new Error(`Result mismatch: ${diff}`);

  // 2 warmup runs
  for (let w = 0; w < 2; w++) {
    runSequential(N_STEPS);
    await runParallel(N_STEPS, 4);
  }

  const series = { seq: [], ...Object.fromEntries(pList.map((p) => [p, []])) };
  for (let r = 0; r < 5; r++) {
    let t0 = performance.now();
    runSequential(N_STEPS);
    series.seq.push(performance.now() - t0);

    for (const p of pList) {
      t0 = performance.now();
      await runParallel(N_STEPS, p);
      series[p].push(performance.now() - t0);
    }
  }

  const stSeq = stats(series.seq);
  const T1 = stSeq.median;
  const out = {
    cpu: os.cpus()[0].model.trim(),
    logicalCores: os.cpus().length,
    nodeVersion: process.version,
    os: `${os.type()} ${os.release()}`,
    N_STEPS,
    diff,
    seq: { ...stSeq, raw: series.seq },
    parallel: {},
  };

  console.log('=== CPU-BOUND ЭКСПЕРИМЕНТ (SteamTables, 200 000 расчётов) ===');
  console.log(`CPU: ${out.cpu} (${out.logicalCores} логич. ядер) | Node ${out.nodeVersion}`);
  console.log(`Проверка корректности: |seq - par4| = ${diff.toExponential(2)}`);
  console.log('p   | Min(ms) | Med(ms) | Max(ms) | Разброс |  S(p) |  E(p) |  f_est');
  console.log(`1   | ${stSeq.min.toFixed(2).padStart(7)} | ${T1.toFixed(2).padStart(7)} | ${stSeq.max.toFixed(2).padStart(7)} | ${stSeq.spreadPct.toFixed(1).padStart(6)}% |  1.00 | 1.000 |      -`);

  for (const p of pList) {
    const st = stats(series[p]);
    const S = T1 / st.median;
    const E = S / p;
    const fEst = (1 / S - 1 / p) / (1 - 1 / p);
    out.parallel[p] = { ...st, S, E, fEst, raw: series[p] };
    console.log(`${String(p).padEnd(3)} | ${st.min.toFixed(2).padStart(7)} | ${st.median.toFixed(2).padStart(7)} | ${st.max.toFixed(2).padStart(7)} | ${st.spreadPct.toFixed(1).padStart(6)}% | ${S.toFixed(2).padStart(5)} | ${E.toFixed(3).padStart(5)} | ${fEst.toFixed(3).padStart(6)}`);
  }

  const resDir = path.join(__dirname, 'results');
  fs.mkdirSync(resDir, { recursive: true });
  fs.writeFileSync(path.join(resDir, 'pz04_cpu.json'), JSON.stringify(out, null, 2));
}
