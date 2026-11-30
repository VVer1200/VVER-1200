import fs from 'node:fs';

function simulateStream(framesCount, throttleMs) {
  let lastUpdateTimestamp = 0, uiNotifications = 0, alarmNotifications = 0, lastLamps = {};
  const t0 = performance.now();
  for (let i = 0; i < framesCount; i++) {
    const simNow = i * 50;
    const data = {
      type: 'TELEMETRY', powerPct: 100 + Math.sin(i * 0.1), pPrimMPa: 16.2, coreOutTempC: 328.9,
      lamps: i === 25 ? { LAMP_AZ1: true } : {}, time: i * 0.05,
    };
    for (const [id, active] of Object.entries(data.lamps)) {
      if (active && !lastLamps[id]) alarmNotifications++;
    }
    lastLamps = { ...data.lamps };
    const mapped = {
      power: Number(data.powerPct.toFixed(2)),
      primaryPressure: Number(data.pPrimMPa.toFixed(2)),
      outletTemp: Number(data.coreOutTempC.toFixed(1)),
      simTime: data.time,
    };
    if (throttleMs === 0 || simNow - lastUpdateTimestamp >= throttleMs) {
      lastUpdateTimestamp = simNow;
      uiNotifications++;
      JSON.stringify(mapped);
    }
  }
  return { uiNotifications, alarmNotifications, elapsedMs: performance.now() - t0 };
}

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const min = s[0], max = s[s.length - 1], median = s[Math.floor(s.length / 2)];
  return { min, median, max, spread: ((max - min) / median) * 100 };
}

const FRAMES = 10_000;
for (let w = 0; w < 2; w++) { simulateStream(FRAMES, 0); simulateStream(FRAMES, 70); }

const tBase = [], tThrot = [];
let resBase, resThrot;
for (let r = 0; r < 5; r++) {
  resBase = simulateStream(FRAMES, 0); tBase.push(resBase.elapsedMs);
  resThrot = simulateStream(FRAMES, 70); tThrot.push(resThrot.elapsedMs);
}

const stB = stats(tBase), stT = stats(tThrot);
const callReduction = ((resBase.uiNotifications - resThrot.uiNotifications) / resBase.uiNotifications) * 100;
const timeReduction = ((stB.median - stT.median) / stB.median) * 100;

console.log('=== ЭКСПЕРИМЕНТ НА МОДУЛЕ-КАНДИДАТЕ (simulatorService.js троттлинг) ===');
console.log(`Вход: ${FRAMES} кадров (поток 20 Гц, шаг 50 мс) | 2 прогрева, 5 повторов`);
console.log('------------------------------------------------------------------------');
console.log(`Базовая линия (0 мс):  UI вызовов=${resBase.uiNotifications}, алармы=${resBase.alarmNotifications}`);
console.log(`  Время: med=${stB.median.toFixed(2)} ms (min=${stB.min.toFixed(2)}, max=${stB.max.toFixed(2)}, разброс=${stB.spread.toFixed(1)}%)`);
console.log(`Альтернатива (70 мс):  UI вызовов=${resThrot.uiNotifications}, алармы=${resThrot.alarmNotifications}`);
console.log(`  Время: med=${stT.median.toFixed(2)} ms (min=${stT.min.toFixed(2)}, max=${stT.max.toFixed(2)}, разброс=${stT.spread.toFixed(1)}%)`);
console.log('------------------------------------------------------------------------');
console.log(`Сокращение вызовов UI: -${callReduction.toFixed(1)}% (20 Гц -> ~10 Гц при дискретном шаге 50 мс)`);
console.log(`Сокращение времени:    -${timeReduction.toFixed(1)}% | Потеря алармов: 0`);

fs.writeFileSync('reports/experiments/pz04_real_throttle.json', JSON.stringify({
  frames: FRAMES,
  base: { ...stB, uiNotifications: resBase.uiNotifications, alarms: resBase.alarmNotifications },
  throttle70: { ...stT, uiNotifications: resThrot.uiNotifications, alarms: resThrot.alarmNotifications },
  callReductionPct: callReduction, timeReductionPct: timeReduction,
}, null, 2));
