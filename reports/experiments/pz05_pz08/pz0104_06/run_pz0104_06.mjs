// run_pz0104_06.mjs — воспроизведение, локализация, проверка исправления (15c471c~1 vs 15c471c) и диагностика (Р4)
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const OUT_DIR = path.resolve('C:/Users/Полина/.gemini/antigravity/brain/8bbf94e2-f1ab-498b-95ee-08aed0b32360/scratch/lab_runs/pz0104_06');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Извлекаем обе реальные версии simulatorService.js из git без изменения рабочего дерева
const repoDir = 'C:/VVER-1200-main';
const beforeSrc = execSync('git show 15c471c~1:power-unit-operator-simulator/src/services/simulatorService.js', { cwd: repoDir, encoding: 'utf8' });
const afterSrc  = execSync('git show 15c471c:power-unit-operator-simulator/src/services/simulatorService.js', { cwd: repoDir, encoding: 'utf8' });

const beforeFile = path.join(OUT_DIR, 'simulatorService_before.mjs');
const afterFile  = path.join(OUT_DIR, 'simulatorService_after.mjs');
fs.writeFileSync(beforeFile, beforeSrc, 'utf8');
fs.writeFileSync(afterFile, afterSrc, 'utf8');

const { SimulatorService: SvcBefore } = await import('file:///' + beforeFile.replace(/\\/g, '/'));
const { SimulatorService: SvcAfter }  = await import('file:///' + afterFile.replace(/\\/g, '/'));

function runScenario(SvcClass, versionLabel, { diag = false } = {}) {
  const svc = new SvcClass();
  svc.status = 'connected';
  const notifications = [];
  const diagLog = [];

  svc.onLinkQuality((lq) => {
    notifications.push({ ...lq });
  });

  // Детерминированный прогон: 20 пакетов с шагом 50 мс (t = 1000..1950 мс) + тики таймера 250 мс (1250, 1500, 1750, 2000)
  const baseT = 1000;
  let pktCount = 0;
  let timerCount = 0;

  for (let offset = 0; offset <= 1000; offset += 50) {
    const t = baseT + offset;
    if (offset < 1000) {
      pktCount++;
      const beforeN = notifications.length;
      svc._updateLinkQuality(t, true);
      const notified = notifications.length > beforeN;
      if (diag && (pktCount <= 3 || pktCount === 20)) {
        diagLog.push(`[DIAG][${versionLabel}] t=${t}ms src=packet#${pktCount} hz=${svc.packetTimestamps.length} stale=${svc.linkQuality.stale} notified=${notified} totalNotifs=${notifications.length}`);
      }
    }
    if (offset > 0 && offset % 250 === 0) {
      timerCount++;
      const beforeN = notifications.length;
      svc._updateLinkQuality(t, false);
      const notified = notifications.length > beforeN;
      if (diag) {
        diagLog.push(`[DIAG][${versionLabel}] t=${t}ms src=timer#${timerCount} hz=${svc.packetTimestamps.length} stale=${svc.linkQuality.stale} notified=${notified} totalNotifs=${notifications.length}`);
      }
    }
  }

  // Штатный случай: переход в stale (пауза > 500 мс, затем приход пакета — немедленный сброс stale)
  const beforeStale = notifications.length;
  svc._updateLinkQuality(baseT + 2600, false); // age > 500ms -> stale=true
  const staleEnterNotified = notifications.length > beforeStale && svc.linkQuality.stale === true;
  const beforeRecover = notifications.length;
  svc._updateLinkQuality(baseT + 2650, true);  // новый пакет -> stale=false (немедленно)
  const staleRecoverNotified = notifications.length > beforeRecover && svc.linkQuality.stale === false;

  return {
    version: versionLabel,
    packets: pktCount,
    timerTicks: timerCount,
    streamNotifs: beforeStale,
    staleEnterNotified,
    staleRecoverNotified,
    diagLog
  };
}

// Р1: Воспроизведение (3 повтора на 15c471c~1)
const r1Repeats = [1, 2, 3].map(run => ({ run, ...runScenario(SvcBefore, '15c471c~1 (b502c73)') }));

// Р2: Локализация (трассировка первого расхождения на пакете #1 и #2)
const svcLoc = new SvcBefore();
svcLoc.status = 'connected';
const locTrace = [];
svcLoc.onLinkQuality((lq) => locTrace.push({ event: 'UI_NOTIFY', lq: { ...lq } }));
for (let i = 0; i < 3; i++) {
  const t = 1000 + i * 50;
  const prevHz = svcLoc.linkQuality.hz;
  const prevStale = svcLoc.linkQuality.stale;
  locTrace.push({ event: 'CALL_ENTER', packet: i + 1, t, isNewPacket: true, prevHz, prevStale });
  svcLoc._updateLinkQuality(t, true);
  locTrace.push({ event: 'CALL_EXIT', packet: i + 1, newHz: svcLoc.linkQuality.hz, newStale: svcLoc.linkQuality.stale });
}

// Р3: Сравнение до (15c471c~1) и после (15c471c)
const beforeRes = runScenario(SvcBefore, '15c471c~1', { diag: true });
const afterRes  = runScenario(SvcAfter,  '15c471c',   { diag: true });

const result = {
  nodeVersion: process.version,
  beforeCommit: '15c471c~1 (b502c73)',
  afterCommit: '15c471c',
  contractExpectedStreamNotifs: 4,
  r1Repeats,
  locTrace,
  r3Comparison: { before: beforeRes, after: afterRes }
};

fs.writeFileSync(path.join(OUT_DIR, 'pz0104_06_results.json'), JSON.stringify(result, null, 2), 'utf8');
console.log('=== PZ 01.04-06 SUMMARY ===');
console.log('R1 (3 repeats before fix):', r1Repeats.map(r => `run#${r.run}: notifs=${r.streamNotifs} (expected <=4)`).join(' | '));
console.log('R3 before:', beforeRes.streamNotifs, 'staleEnter:', beforeRes.staleEnterNotified, 'staleRecover:', beforeRes.staleRecoverNotified);
console.log('R3 after :', afterRes.streamNotifs,  'staleEnter:', afterRes.staleEnterNotified,  'staleRecover:', afterRes.staleRecoverNotified);
console.log('R4 DIAG BEFORE:\n' + beforeRes.diagLog.join('\n'));
console.log('R4 DIAG AFTER:\n' + afterRes.diagLog.join('\n'));
