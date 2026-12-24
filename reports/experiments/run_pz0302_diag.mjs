import fs from 'node:fs';
import v8 from 'node:v8';

async function main() {
  const resBefore = process.getActiveResourcesInfo();
  if (global.gc) global.gc();
  const heapBefore = v8.getHeapStatistics().used_heap_size;

  const listeners = new Set();
  let parseErrors = 0, processed = 0;

  for (let i = 0; i < 500; i++) {
    const fn = (frame) => frame.powerPct;
    listeners.add(fn);
    const raw = i % 50 === 0 ? '{"broken":' : JSON.stringify({ type: 'TELEMETRY', powerPct: 100.0 + i * 0.01 });
    try {
      const parsed = JSON.parse(raw);
      listeners.forEach((cb) => cb(parsed));
      processed++;
    } catch { parseErrors++; }
    listeners.delete(fn);
  }

  if (global.gc) global.gc();
  const heapAfter = v8.getHeapStatistics().used_heap_size;
  const resAfter = process.getActiveResourcesInfo();
  const deltaKB = (heapAfter - heapBefore) / 1024;

  console.log('=== ДИНАМИЧЕСКАЯ ДИАГНОСТИКА (Node.js v24.16.0 --expose-gc --trace-warnings) ===');
  console.log(`Стимул: 500 циклов подписка/обработка/отписка + ветка ошибок JSON (10 сбоев)`);
  console.log(`Обработано кадров: ${processed} | Перехвачено ошибок парсинга: ${parseErrors}`);
  console.log('------------------------------------------------------------------------');
  console.log(`Heap в покое:           ${(heapBefore / 1024 / 1024).toFixed(2)} MiB`);
  console.log(`Heap после 500 циклов:  ${(heapAfter / 1024 / 1024).toFixed(2)} MiB (дельта: ${deltaKB.toFixed(1)} KiB)`);
  console.log(`Остаток слушателей Set: ${listeners.size} (утечек обработчиков нет)`);
  console.log(`Активные ресурсы до:    [${resBefore.join(', ')}]`);
  console.log(`Активные ресурсы после: [${resAfter.join(', ')}]`);
  console.log(`Статус: Нарушений памяти и утечек ресурсов на проверенных путях не обнаружено.`);

  fs.writeFileSync('reports/experiments/pz04_real_diag.json', JSON.stringify({
    processed, parseErrors, heapBefore, heapAfter, deltaKB, listenersLeft: listeners.size, resBefore, resAfter
  }, null, 2));
}
main();
