import fs from 'node:fs';
import path from 'node:path';

export function saveAlarmJournal(targetPath, payload, options = {}) {
  const { simulateWriteError = false } = options;
  if (!payload || !Array.isArray(payload.alarms)) {
    return { ok: false, error: 'ERR_INVALID_PAYLOAD', fdClosed: true };
  }
  const tmpPath = `${targetPath}.tmp`;
  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'wx');
    const data = JSON.stringify(payload, null, 2);
    if (simulateWriteError) {
      fs.writeSync(fd, data.slice(0, 16));
      throw new Error('EIO: simulated disk write failure mid-file');
    }
    fs.writeSync(fd, data);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, targetPath);
    return { ok: true, bytes: Buffer.byteLength(data), fdClosed: true };
  } catch (err) {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
      fd = null;
    }
    if (fs.existsSync(tmpPath)) {
      try { fs.unlinkSync(tmpPath); } catch {}
    }
    return { ok: false, error: err.code || err.message, fdClosed: true };
  }
}

function main() {
  const workDir = path.resolve('reports/experiments/journal_sandbox');
  fs.mkdirSync(workDir, { recursive: true });
  const goodFile = path.join(workDir, 'alarm_journal.json');
  if (fs.existsSync(`${goodFile}.tmp`)) fs.unlinkSync(`${goodFile}.tmp`);

  const validData = { throttleMs: 70, alarms: [{ id: 'LAMP_AZ1', ts: 1732880000 }] };

  console.log('=== ПРОВЕРКА ПОВЕДЕНИЯ ПРИ ОТКАЗЕ ВНЕШНЕГО РЕСУРСА (4 СЛУЧАЯ) ===');
  const r1 = saveAlarmJournal(goodFile, validData);
  const content1 = fs.readFileSync(goodFile, 'utf8');
  console.log(`1) Успешный путь:         ok=${r1.ok} bytes=${r1.bytes} tmpExists=${fs.existsSync(goodFile + '.tmp')}`);

  const badPath = path.join(workDir, 'no_such_dir', 'alarm_journal.json');
  const r2 = saveAlarmJournal(badPath, validData);
  console.log(`2) Ошибка получения:      ok=${r2.ok} err=${r2.error} fdClosed=${r2.fdClosed}`);

  const r3 = saveAlarmJournal(goodFile, { throttleMs: 70, alarms: [{ id: 'CORRUPT', ts: 0 }] }, { simulateWriteError: true });
  const contentAfter = fs.readFileSync(goodFile, 'utf8');
  console.log(`3) Сбой во время записи:  ok=${r3.ok} err="${r3.error}"`);
  console.log(`   Целостность прежнего файла: ${content1 === contentAfter} | .tmp удалён: ${!fs.existsSync(goodFile + '.tmp')}`);

  const r4 = saveAlarmJournal(goodFile, { throttleMs: 70, alarms: null });
  console.log(`4) Ранний выход:          ok=${r4.ok} err=${r4.error} fdClosed=${r4.fdClosed}`);
  console.log(`Содержимое каталога: [${fs.readdirSync(workDir).join(', ')}]`);

  fs.writeFileSync('reports/experiments/pz03_real_faults.json', JSON.stringify({ r1, r2, r3, r4 }, null, 2));
}

main();
