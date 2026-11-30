import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const N_FRAMES = 200_000;

function computeFrame(i) {
  const p = 100 + Math.sin(i * 0.01) * 5;
  const pr = 16.2 + Math.cos(i * 0.007) * 1.5;
  const tOut = 328.9 + Math.sin(i * 0.003) * 8;
  let score = 0;
  for (let k = 0; k < 25; k++) {
    score += Math.sqrt(Math.abs(p * pr + k)) * 0.001 + (tOut > 335 ? 1 : 0);
  }
  return score;
}

function runSequential(n) {
  let total = 0;
  for (let i = 0; i < n; i++) {
    total += computeFrame(i);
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
      if (start >= end) { done++; if (done === p) resolve(total); continue; }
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
  const min = s[0], max = s[s.length - 1], median = s[Math.floor(s.length / 2)];
  return { min, median, max, spread: ((max - min) / median) * 100 };
}

if (!isMainThread) {
  let part = 0;
  for (let i = workerData.start; i < workerData.end; i++) part += computeFrame(i);
  parentPort.postMessage(part);
} else {
  const pList = [2, 4, 8];
  const refSeq = runSequential(N_FRAMES);
  const refPar = await runParallel(N_FRAMES, 4);
  if (Math.abs(refSeq - refPar) > 1e-4) throw new Error('Mismatch');

  for (let i = 0; i < 2; i++) { runSequential(N_FRAMES); await runParallel(N_FRAMES, 4); }

  const series = { seq: [], 2: [], 4: [], 8: [] };
  for (let r = 0; r < 5; r++) {
    let t0 = performance.now();
    runSequential(N_FRAMES);
    series.seq.push(performance.now() - t0);
    for (const p of pList) {
      t0 = performance.now();
      await runParallel(N_FRAMES, p);
      series[p].push(performance.now() - t0);
    }
  }

  const stSeq = stats(series.seq);
  const T1 = stSeq.median;
  console.log('=== CPU-BOUND ЭКСПЕРИМЕНТ (нормализация 200 000 кадров телеметрии) ===');
  console.log(`CPU: ${os.cpus()[0].model.trim()} (${os.cpus().length} логич. ядер) | Node ${process.version}`);
  console.log(`Корректность: |seq - par4| = ${Math.abs(refSeq - refPar).toExponential(2)} (совпадают)`);
  console.log('------------------------------------------------------------------------');
  console.log('Вариант | Min(ms) | Med(ms) | Max(ms) | Разброс |  S(p) |  E(p) | f_est');
  console.log('------------------------------------------------------------------------');
  console.log(`Seq (1) | ${stSeq.min.toFixed(1).padStart(7)} | ${T1.toFixed(1).padStart(7)} | ${stSeq.max.toFixed(1).padStart(7)} | ${stSeq.spread.toFixed(1).padStart(6)}% |  1.00 | 1.000 |   -`);

  const out = { cpu: os.cpus()[0].model.trim(), logicalCores: os.cpus().length, N_FRAMES, seq: stSeq, parallel: {} };
  for (const p of pList) {
    const st = stats(series[p]);
    const S = T1 / st.median;
    const E = S / p;
    const fEst = (1 / S - 1 / p) / (1 - 1 / p);
    out.parallel[p] = { ...st, S, E, fEst, raw: series[p] };
    console.log(`Par p=${p} | ${st.min.toFixed(1).padStart(7)} | ${st.median.toFixed(1).padStart(7)} | ${st.max.toFixed(1).padStart(7)} | ${st.spread.toFixed(1).padStart(6)}% | ${S.toFixed(2).padStart(5)} | ${E.toFixed(3).padStart(5)} | ${fEst.toFixed(3)}`);
  }
  fs.writeFileSync('reports/experiments/pz04_real_cpu.json', JSON.stringify(out, null, 2));
}
