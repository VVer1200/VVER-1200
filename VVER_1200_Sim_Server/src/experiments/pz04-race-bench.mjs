import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKERS = 4;
const INC_PER_WORKER = 5000;
const EXPECTED = WORKERS * INC_PER_WORKER;

if (!isMainThread) {
  const { sab, mode } = workerData;
  const arr = new Int32Array(sab);
  if (mode === 'racy') {
    for (let i = 0; i < INC_PER_WORKER; i++) {
      const v = arr[0];
      Atomics.wait(arr, 1, 999, 0); // yield to widen read-modify-write race window
      arr[0] = v + 1;
    }
    parentPort.postMessage(0);
  } else if (mode === 'atomic') {
    for (let i = 0; i < INC_PER_WORKER; i++) {
      Atomics.add(arr, 0, 1);
    }
    parentPort.postMessage(0);
  } else if (mode === 'local') {
    let localCount = 0;
    for (let i = 0; i < INC_PER_WORKER; i++) {
      localCount++;
    }
    parentPort.postMessage(localCount);
  }
} else {
  async function runOnce(mode) {
    const sab = new SharedArrayBuffer(16);
    const arr = new Int32Array(sab);
    const parts = await Promise.all(
      Array.from({ length: WORKERS }, () => new Promise((resolve, reject) => {
        const w = new Worker(__filename, { workerData: { sab, mode } });
        w.on('message', resolve);
        w.on('error', reject);
      })),
    );
    return mode === 'local' ? parts.reduce((a, b) => a + b, 0) : arr[0];
  }

  function stats(arr) {
    const s = [...arr].sort((a, b) => a - b);
    const min = s[0];
    const max = s[s.length - 1];
    const median = s[Math.floor(s.length / 2)];
    return { min, median, max, spreadPct: ((max - min) / median) * 100 };
  }

  const RUNS = 10;
  let broken = 0;
  const racyVals = [];
  for (let r = 0; r < RUNS; r++) {
    const val = await runOnce('racy');
    racyVals.push(val);
    if (val !== EXPECTED) broken++;
  }

  // 2 warmup runs for correct variants
  for (let w = 0; w < 2; w++) {
    await runOnce('atomic');
    await runOnce('local');
  }

  let atomicBroken = 0;
  let localBroken = 0;
  const tAtomic = [];
  const tLocal = [];

  for (let r = 0; r < 5; r++) {
    let t0 = performance.now();
    if ((await runOnce('atomic')) !== EXPECTED) atomicBroken++;
    tAtomic.push(performance.now() - t0);

    t0 = performance.now();
    if ((await runOnce('local')) !== EXPECTED) localBroken++;
    tLocal.push(performance.now() - t0);
  }

  const stA = stats(tAtomic);
  const stL = stats(tLocal);
  const syncCostMs = stA.median - stL.median;

  console.log('=== ЭКСПЕРИМЕНТ С РАЗДЕЛЯЕМЫМ СОСТОЯНИЕМ (счётчик срабатываний АЗ-1/ПЗ-1) ===');
  console.log(`Инвариант: счётчик == ${EXPECTED} (${WORKERS} потока x ${INC_PER_WORKER})`);
  console.log(`1) Без синхронизации (racy): нарушен в ${broken}/${RUNS} запусках`);
  console.log(`   Значения: [${racyVals.join(', ')}]`);
  console.log(`2) Atomics.add:        нарушений ${atomicBroken}/5`);
  console.log(`3) Локальные счётчики: нарушений ${localBroken}/5`);
  console.log(`Локальные: med=${stL.median.toFixed(2)} ms (min=${stL.min.toFixed(2)}, max=${stL.max.toFixed(2)}, разброс=${stL.spreadPct.toFixed(1)}%)`);
  console.log(`Atomics:   med=${stA.median.toFixed(2)} ms (min=${stA.min.toFixed(2)}, max=${stA.max.toFixed(2)}, разброс=${stA.spreadPct.toFixed(1)}%)`);
  console.log(`Стоимость синхронизации (Atomics - Local): ${syncCostMs.toFixed(2)} ms`);

  const resDir = path.join(__dirname, 'results');
  fs.mkdirSync(resDir, { recursive: true });
  fs.writeFileSync(path.join(resDir, 'pz04_race.json'), JSON.stringify({
    expected: EXPECTED,
    runs: RUNS,
    broken,
    racyVals,
    atomicBroken,
    localBroken,
    local: { ...stL, raw: tLocal },
    atomic: { ...stA, raw: tAtomic },
    syncCostMs,
  }, null, 2));
}
