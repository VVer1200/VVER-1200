import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ioDir = path.join(os.tmpdir(), 'vver_pz04_io_sandbox');
const N_FILES = 64;

function prepareFiles() {
  fs.mkdirSync(ioDir, { recursive: true });
  const payload = JSON.stringify({
    type: 'TELEMETRY',
    powerMW: 3200.0,
    pPrimMPa: 16.2,
    pSecMPa: 7.0,
    coreOutTempC: 328.9,
    snapshotPadding: 'VVER1200_LOG_'.repeat(3000),
  });
  const files = [];
  for (let i = 0; i < N_FILES; i++) {
    const fp = path.join(ioDir, `telemetry_${String(i).padStart(3, '0')}.json`);
    if (!fs.existsSync(fp)) fs.writeFileSync(fp, payload);
    files.push(fp);
  }
  return files;
}

function readSyncAll(files) {
  let totalBytes = 0;
  for (const f of files) {
    totalBytes += Buffer.byteLength(fs.readFileSync(f, 'utf8'));
  }
  return totalBytes;
}

async function readConcurrent(files, k) {
  let totalBytes = 0;
  let idx = 0;
  async function worker() {
    while (idx < files.length) {
      const f = files[idx++];
      const data = await fs.promises.readFile(f, 'utf8');
      totalBytes += Buffer.byteLength(data);
    }
  }
  await Promise.all(Array.from({ length: k }, () => worker()));
  return totalBytes;
}

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const min = s[0];
  const max = s[s.length - 1];
  const median = s[Math.floor(s.length / 2)];
  return { min, median, max, spreadPct: ((max - min) / median) * 100 };
}

async function main() {
  const files = prepareFiles();
  const refBytes = readSyncAll(files);
  const concBytes = await readConcurrent(files, 8);
  if (refBytes !== concBytes) throw new Error(`Byte mismatch: ${refBytes} vs ${concBytes}`);

  const kList = [4, 8, 16];
  // 2 warmup runs (warm FS cache)
  for (let w = 0; w < 2; w++) {
    readSyncAll(files);
    await readConcurrent(files, 8);
  }

  const series = { sync: [], 4: [], 8: [], 16: [] };
  for (let r = 0; r < 5; r++) {
    let t0 = performance.now();
    readSyncAll(files);
    series.sync.push(performance.now() - t0);

    for (const k of kList) {
      t0 = performance.now();
      await readConcurrent(files, k);
      series[k].push(performance.now() - t0);
    }
  }

  const mib = refBytes / (1024 * 1024);
  const out = { files: N_FILES, mib, cache: 'warm', results: {} };

  console.log(`=== I/O-BOUND ЭКСПЕРИМЕНТ (${N_FILES} файлов, ${mib.toFixed(2)} MiB, тёплый кэш ФС) ===`);
  console.log('Вариант        | Min(ms) | Med(ms) | Max(ms) | Разброс | Пропускная(MiB/s)');

  for (const key of ['sync', ...kList]) {
    const st = stats(series[key]);
    const tp = mib / (st.median / 1000);
    const label = key === 'sync' ? 'readSync (k=1)' : `readConc (k=${key})`;
    console.log(`${label.padEnd(14)} | ${st.min.toFixed(2).padStart(7)} | ${st.median.toFixed(2).padStart(7)} | ${st.max.toFixed(2).padStart(7)} | ${st.spreadPct.toFixed(1).padStart(6)}% | ${tp.toFixed(1).padStart(17)}`);
    out.results[key] = { ...st, throughputMiBs: tp, raw: series[key] };
  }

  const resDir = path.join(__dirname, 'results');
  fs.mkdirSync(resDir, { recursive: true });
  fs.writeFileSync(path.join(resDir, 'pz04_io.json'), JSON.stringify(out, null, 2));
}

main();
