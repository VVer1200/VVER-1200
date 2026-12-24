import fs from 'node:fs';
import path from 'node:path';

const ioDir = path.resolve('reports/experiments/io_sandbox');
const N_FILES = 64;

function prepareFiles() {
  fs.mkdirSync(ioDir, { recursive: true });
  const payload = JSON.stringify({
    type: 'TELEMETRY', powerPct: 100.0, pPrimMPa: 16.2, coreOutTempC: 328.9,
    padding: 'VVER1200_'.repeat(4000),
  });
  const files = [];
  for (let i = 0; i < N_FILES; i++) {
    const fp = path.join(ioDir, `frame_${String(i).padStart(3, '0')}.json`);
    if (!fs.existsSync(fp)) fs.writeFileSync(fp, payload);
    files.push(fp);
  }
  return files;
}

function readSyncAll(files) {
  let totalBytes = 0;
  for (const f of files) totalBytes += Buffer.byteLength(fs.readFileSync(f, 'utf8'));
  return totalBytes;
}

async function readConc(files, k) {
  let totalBytes = 0, idx = 0;
  async function worker() {
    while (idx < files.length) {
      const data = await fs.promises.readFile(files[idx++], 'utf8');
      totalBytes += Buffer.byteLength(data);
    }
  }
  await Promise.all(Array.from({ length: k }, () => worker()));
  return totalBytes;
}

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return { min: s[0], median: s[Math.floor(s.length / 2)], max: s[s.length - 1] };
}

async function main() {
  const files = prepareFiles();
  const refBytes = readSyncAll(files);
  const concBytes = await readConc(files, 8);
  if (refBytes !== concBytes) throw new Error('Mismatch');

  const kList = [4, 8, 16];
  for (let w = 0; w < 2; w++) { readSyncAll(files); await readConc(files, 8); }

  const series = { sync: [], 4: [], 8: [], 16: [] };
  for (let r = 0; r < 5; r++) {
    let t0 = performance.now();
    readSyncAll(files);
    series.sync.push(performance.now() - t0);
    for (const k of kList) {
      t0 = performance.now();
      await readConc(files, k);
      series[k].push(performance.now() - t0);
    }
  }

  const mib = refBytes / (1024 * 1024);
  console.log(`=== I/O-BOUND ЭКСПЕРИМЕНТ (${N_FILES} файлов, ${mib.toFixed(2)} MiB, тёплый кэш ФС) ===`);
  console.log('------------------------------------------------------------------------');
  console.log('Вариант        | Min(ms) | Med(ms) | Max(ms) | Разброс | Пропускная(MiB/s)');
  console.log('------------------------------------------------------------------------');

  const out = { files: N_FILES, mib, cache: 'warm', results: {} };
  for (const key of ['sync', ...kList]) {
    const st = stats(series[key]);
    const spread = ((st.max - st.min) / st.median) * 100;
    const tp = mib / (st.median / 1000);
    const label = key === 'sync' ? 'readSync (k=1)' : `readConc (k=${key})`;
    console.log(`${label.padEnd(14)} | ${st.min.toFixed(2).padStart(7)} | ${st.median.toFixed(2).padStart(7)} | ${st.max.toFixed(2).padStart(7)} | ${spread.toFixed(1).padStart(6)}% | ${tp.toFixed(1).padStart(17)}`);
    out.results[key] = { ...st, spread, throughputMiBs: tp };
  }
  fs.writeFileSync('reports/experiments/pz04_real_io.json', JSON.stringify(out, null, 2));
}

main();
