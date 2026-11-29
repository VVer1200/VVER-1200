import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const WORKERS = 4;
const INC_PER_WORKER = 5000;
const EXPECTED = WORKERS * INC_PER_WORKER;

if (!isMainThread) {
  const { sab, mode } = workerData;
  const arr = new Int32Array(sab);
  if (mode === 'racy') {
    for (let i = 0; i < INC_PER_WORKER; i++) {
      const v = arr[0];
      Atomics.wait(arr, 1, 999, 0);
      arr[0] = v + 1;
    }
    parentPort.postMessage(0);
  } else if (mode === 'atomic') {
    for (let i = 0; i < INC_PER_WORKER; i++) Atomics.add(arr, 0, 1);
    parentPort.postMessage(0);
  } else if (mode === 'local') {
    let local = 0;
    for (let i = 0; i < INC_PER_WORKER; i++) local++;
    parentPort.postMessage(local);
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
      }))
    );
    return mode === 'local' ? parts.reduce((a, b) => a + b, 0) : arr[0];
  }

  function stats(arr) {
    const s = [...arr].sort((a, b) => a - b);
    return { min: s[0], median: s[Math.floor(s.length / 2)], max: s[s.length - 1] };
  }

  const RUNS = 10;
  let broken = 0;
  const racyVals = [];
  for (let r = 0; r < RUNS; r++) {
    const val = await runOnce('racy');
    racyVals.push(val);
    if (val !== EXPECTED) broken++;
  }

  let atomicBroken = 0, localBroken = 0;
  const tAtomic = [], tLocal = [];
  await runOnce('atomic'); await runOnce('local');

  for (let r = 0; r < 5; r++) {
    let t0 = performance.now();
    if ((await runOnce('atomic')) !== EXPECTED) atomicBroken++;
    tAtomic.push(performance.now() - t0);
    t0 = performance.now();
    if ((await runOnce('local')) !== EXPECTED) localBroken++;
    tLocal.push(performance.now() - t0);
  }

  const stA = stats(tAtomic), stL = stats(tLocal);
  const cost = stA.median - stL.median;

  console.log('=== ЭКСПЕРИМЕНТ С РАЗДЕЛЯЕМЫМ СОСТОЯНИЕМ (SharedArrayBuffer) ===');
  console.log(`Инвариант: счетчик аварий == ${EXPECTED} (${WORKERS} потока x ${INC_PER_WORKER})`);
  console.log(`1) Без синхронизации (racy): нарушен в ${broken}/${RUNS} запусках`);
  console.log(`   Значения: [${racyVals.slice(0, 6).join(', ')} ...]`);
  console.log(`2) Повторная проверка (Atomics.add): нарушений ${atomicBroken}/5`);
  console.log(`3) Повторная проверка (локальные):   нарушений ${localBroken}/5`);
  console.log('------------------------------------------------------------------------');
  console.log(`Стоимость синхронизации (корректные варианты, 5 повторов):`);
  console.log(`  Локальные счётчики: med=${stL.median.toFixed(2)} ms (min=${stL.min.toFixed(2)}, max=${stL.max.toFixed(2)})`);
  console.log(`  Atomics.add:        med=${stA.median.toFixed(2)} ms (min=${stA.min.toFixed(2)}, max=${stA.max.toFixed(2)})`);
  console.log(`  Разница (цена):     +${cost.toFixed(2)} ms`);

  fs.writeFileSync('reports/experiments/pz04_real_race.json', JSON.stringify({
    expected: EXPECTED, runs: RUNS, broken, racyVals, atomicBroken, localBroken,
    local: stL, atomic: stA, syncCostMs: cost
  }, null, 2));
}
