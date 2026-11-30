import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ReactorEngine } from '../../dist/simulation/reactor-engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STEPS = 1000;
const DT = 0.05;

function getNominalInputs() {
  return {
    rodPositionTarget: 0.70,
    rodControlMode: 'MANUAL',
    boronInjectionRate: 0.0,
    boronPumpActive: false,
    pureWaterPumpActive: false,
    turbineValveTarget: 1.00,
    turbineStopValvesOpen: true,
    feedwaterControlMode: 'AUTO',
    feedwaterFlowTarget: 1773.25,
    pzrControlMode: 'AUTO',
    pzrSprayValveTarget: 0.0,
    pzrHeaterPowerTarget: 0.18,
    rcpActive: [true, true, true, true],
    rcpSpeedTarget: 1.0,
    bruKTarget: -1,
    bruATarget: -1,
    gridConnected: true,
    manualScram: false,
  };
}

function runBaselineMain() {
  const engine = new ReactorEngine();
  const inputs = getNominalInputs();
  let lastState = null;
  for (let i = 0; i < STEPS; i++) {
    lastState = engine.step(DT, inputs);
  }
  return lastState.derived.Q_thermal;
}

function runWorkerOffload(worker) {
  return new Promise((resolve, reject) => {
    const inputs = getNominalInputs();
    let count = 0;
    const onMsg = (msg) => {
      count++;
      if (count < STEPS) {
        worker.postMessage({ type: 'STEP', dt: DT, inputs });
      } else {
        worker.off('message', onMsg);
        worker.off('error', reject);
        resolve(msg.Q_thermal);
      }
    };
    worker.on('message', onMsg);
    worker.on('error', reject);
    worker.postMessage({ type: 'RESET' });
    worker.postMessage({ type: 'STEP', dt: DT, inputs });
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
  let engine = new ReactorEngine();
  parentPort.on('message', (msg) => {
    if (msg.type === 'RESET') {
      engine = new ReactorEngine();
    } else if (msg.type === 'STEP') {
      const st = engine.step(msg.dt, msg.inputs);
      parentPort.postMessage({ Q_thermal: st.derived.Q_thermal });
    }
  });
} else {
  const worker = new Worker(__filename);
  const qBase = runBaselineMain();
  const qWork = await runWorkerOffload(worker);
  if (Math.abs(qBase - qWork) > 1e-6) {
    throw new Error(`Mismatch: ${qBase} vs ${qWork}`);
  }

  // 2 warmup runs
  for (let w = 0; w < 2; w++) {
    runBaselineMain();
    await runWorkerOffload(worker);
  }

  const tBase = [];
  const tWork = [];
  for (let r = 0; r < 5; r++) {
    let t0 = performance.now();
    runBaselineMain();
    tBase.push(performance.now() - t0);

    t0 = performance.now();
    await runWorkerOffload(worker);
    tWork.push(performance.now() - t0);
  }

  await worker.terminate();

  const stB = stats(tBase);
  const stW = stats(tWork);
  const slowdownFactor = stW.median / stB.median;

  console.log(`=== МОДУЛЬ-КАНДИДАТ ReactorEngine.step (${STEPS} шагов по 50 мс) ===`);
  console.log(`Корректность: Q_thermal_base=${qBase.toFixed(4)} МВт, Q_thermal_worker=${qWork.toFixed(4)} МВт`);
  console.log(`Базовая линия (main):    med=${stB.median.toFixed(2)} ms (min=${stB.min.toFixed(2)}, max=${stB.max.toFixed(2)}, разброс=${stB.spreadPct.toFixed(1)}%)`);
  console.log(`Вынос в worker_threads:  med=${stW.median.toFixed(2)} ms (min=${stW.min.toFixed(2)}, max=${stW.max.toFixed(2)}, разброс=${stW.spreadPct.toFixed(1)}%)`);
  console.log(`Отношение (worker/main): ${slowdownFactor.toFixed(1)}x (накладные расходы IPC превышают расчёт)`);

  const resDir = path.join(__dirname, 'results');
  fs.mkdirSync(resDir, { recursive: true });
  fs.writeFileSync(path.join(resDir, 'pz04_candidate.json'), JSON.stringify({
    steps: STEPS,
    qBase,
    qWork,
    baseline: { ...stB, raw: tBase },
    workerOffload: { ...stW, raw: tWork },
    slowdownFactor,
  }, null, 2));
}
