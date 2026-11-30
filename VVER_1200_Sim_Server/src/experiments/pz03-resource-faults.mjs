import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function saveProtectionSnapshot(targetPath, payload, options = {}) {
  const { simulateWriteError = false } = options;
  if (!payload || !Array.isArray(payload.events)) {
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
      try { fs.closeSync(fd); } catch { /* ignore close error */ }
    }
    if (fs.existsSync(tmpPath)) {
      try { fs.unlinkSync(tmpPath); } catch { /* ignore unlink error */ }
    }
    return { ok: false, error: err.code || err.message, fdClosed: true };
  }
}

function main() {
  const workDir = path.join(os.tmpdir(), 'vver_pz03_journal_sandbox');
  fs.mkdirSync(workDir, { recursive: true });
  const goodFile = path.join(workDir, 'protection_snapshot.json');
  if (fs.existsSync(goodFile)) fs.unlinkSync(goodFile);
  if (fs.existsSync(`${goodFile}.tmp`)) fs.unlinkSync(`${goodFile}.tmp`);

  const validData = { dt: 0.05, events: [{ id: 'LAMP_AZ1', simTime: 12.5 }] };

  console.log('=== ПРОВЕРКА ПОВЕДЕНИЯ ПРИ ОТКАЗЕ ВНЕШНЕГО РЕСУРСА (4 СЛУЧАЯ) ===');
  const r1 = saveProtectionSnapshot(goodFile, validData);
  const content1 = fs.readFileSync(goodFile, 'utf8');
  console.log(`1) Успешный путь:         ok=${r1.ok} bytes=${r1.bytes} tmpExists=${fs.existsSync(goodFile + '.tmp')}`);

  const badPath = path.join(workDir, 'missing_dir', 'protection_snapshot.json');
  const r2 = saveProtectionSnapshot(badPath, validData);
  console.log(`2) Ошибка получения:      ok=${r2.ok} err=${r2.error} fdClosed=${r2.fdClosed}`);

  const r3 = saveProtectionSnapshot(goodFile, { dt: 0.05, events: [{ id: 'CORRUPT', simTime: 0 }] }, { simulateWriteError: true });
  const contentAfter = fs.readFileSync(goodFile, 'utf8');
  console.log(`3) Сбой во время записи:  ok=${r3.ok} err="${r3.error}"`);
  console.log(`   Целостность прежнего файла: ${content1 === contentAfter} | .tmp удалён: ${!fs.existsSync(goodFile + '.tmp')}`);

  const r4 = saveProtectionSnapshot(goodFile, { dt: 0.05, events: null });
  console.log(`4) Ранний выход:          ok=${r4.ok} err=${r4.error} fdClosed=${r4.fdClosed}`);

  const resDir = path.join(__dirname, 'results');
  fs.mkdirSync(resDir, { recursive: true });
  fs.writeFileSync(path.join(resDir, 'pz03_faults.json'), JSON.stringify({ r1, r2, r3, r4 }, null, 2));
}

main();
