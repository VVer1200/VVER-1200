import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverDir = path.resolve(__dirname, '../..');
const traceDir = path.join(os.tmpdir(), 'vver_pz03_trace');
fs.mkdirSync(traceDir, { recursive: true });
for (const f of fs.readdirSync(traceDir)) fs.unlinkSync(path.join(traceDir, f));

const wsPath = path.join(serverDir, 'node_modules/ws/index.js').replace(/\\/g, '/');
const outTmp = path.join(traceDir, 'last_frame.json').replace(/\\/g, '/');
const clientScript = path.join(traceDir, 'trace_client.mjs');
fs.writeFileSync(clientScript, `
import WebSocket from 'file:///${wsPath}';
import fs from 'node:fs';

const ws = new WebSocket('ws://localhost:3000');
let count = 0;
ws.on('open', () => {
  ws.send(JSON.stringify({ action: 'TOGGLE_RCP', index: 1, value: false }));
});
ws.on('message', (buf) => {
  count++;
  if (count === 5) {
    fs.writeFileSync('${outTmp}', buf.subarray(0, 120));
    ws.close();
  }
});
`);

async function main() {
  const serverProc = spawn('node', ['dist/server.js'], { cwd: serverDir, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200));

  const clientProc = spawn('node', [
    '--trace-events-enabled',
    '--trace-event-categories', 'node,node.net.native,node.fs.sync,v8',
    '--trace-event-file-pattern', `${traceDir}/trace.json`,
    clientScript,
  ], { stdio: 'inherit' });

  await new Promise((r) => clientProc.on('close', r));
  serverProc.kill();

  const traceFile = path.join(traceDir, 'trace.json');
  const raw = JSON.parse(fs.readFileSync(traceFile, 'utf8'));
  const events = raw.traceEvents || [];
  const ownEvents = events.filter((e) =>
    e.cat && (e.cat.includes('net') || e.cat.includes('fs')) &&
    !['fs.sync.lstat', 'fs.sync.realpathSync', 'fs.sync.fstat', 'fs.sync.stat'].includes(e.name),
  );

  console.log('=== ТРАССИРОВКА СИСТЕМНЫХ СОБЫТИЙ (node --trace-events-enabled) ===');
  console.log(`Всего событий: ${events.length} | Собственная фаза (net/fs): ${ownEvents.length}`);
  console.log(`Полная трасса: ${traceFile}`);
  console.log('ts(us)     | cat               | ph | name');
  for (const e of ownEvents.slice(0, 14)) {
    console.log(`${String(e.ts).padStart(10)} | ${String(e.cat).slice(0, 17).padEnd(17)} | ${e.ph.padEnd(2)} | ${e.name}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
