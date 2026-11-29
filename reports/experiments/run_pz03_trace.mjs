import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const traceDir = path.resolve('reports/experiments/trace_out');
if (!fs.existsSync(traceDir)) fs.mkdirSync(traceDir, { recursive: true });
for (const f of fs.readdirSync(traceDir)) fs.unlinkSync(path.join(traceDir, f));

const clientScript = path.resolve('reports/experiments/pz03_trace_client.mjs');
fs.writeFileSync(clientScript, `
import WebSocket from '../../VVER_1200_Sim_Server/node_modules/ws/index.js';
import fs from 'node:fs';

const ws = new WebSocket('ws://localhost:3000');
let count = 0;
ws.on('open', () => {
  ws.send(JSON.stringify({ action: 'TOGGLE_RCP', index: 1, value: false }));
});
ws.on('message', (buf) => {
  count++;
  if (count === 5) {
    fs.writeFileSync('reports/experiments/pz03_last_frame.tmp.json', buf.subarray(0, 120));
    ws.close();
  }
});
`);

async function main() {
  const serverProc = spawn('node', ['dist/server.js'], {
    cwd: path.resolve('VVER_1200_Sim_Server'),
    stdio: 'ignore',
  });
  await new Promise((r) => setTimeout(r, 1200));

  const clientProc = spawn('node', [
    '--trace-events-enabled',
    '--trace-event-categories', 'node,node.net.native,node.fs.sync,v8',
    '--trace-event-file-pattern', `${traceDir}/trace.json`,
    clientScript,
  ], { stdio: 'inherit' });

  await new Promise((r) => clientProc.on('close', r));
  serverProc.kill();
  if (fs.existsSync('reports/experiments/pz03_last_frame.tmp.json')) {
    fs.unlinkSync('reports/experiments/pz03_last_frame.tmp.json');
  }

  const traceFile = path.join(traceDir, 'trace.json');
  const raw = JSON.parse(fs.readFileSync(traceFile, 'utf8'));
  const events = raw.traceEvents || [];
  const ownEvents = events.filter((e) =>
    e.cat && (e.cat.includes('net') || e.cat.includes('fs')) &&
    !['fs.sync.lstat', 'fs.sync.realpathSync', 'fs.sync.fstat', 'fs.sync.stat'].includes(e.name)
  );

  console.log(`=== ТРАССИРОВКА (node --trace-events-enabled) ===`);
  console.log(`Всего событий: ${events.length} | Собственная фаза (net/fs): ${ownEvents.length}`);
  console.log(`Файл полной трассы: reports/experiments/trace_out/trace.json`);
  console.log('------------------------------------------------------------------------');
  console.log('ts(us)     | cat               | ph | name (сопоставление с кодом)');
  console.log('------------------------------------------------------------------------');
  const shown = ownEvents.slice(0, 14);
  for (const e of shown) {
    let hint = '';
    if (e.name.includes('connect') || e.name.includes('socket')) hint = '-> ws:55 new WebSocket';
    else if (e.name.includes('write') || e.name.includes('send')) hint = '-> ws:182 ws.send()';
    else if (e.name.includes('open')) hint = '-> fs.writeFileSync';
    else if (e.name.includes('close')) hint = '-> ws:93 ws.close()';
    console.log(`${String(e.ts).padStart(10)} | ${String(e.cat).slice(0,17).padEnd(17)} | ${e.ph.padEnd(2)} | ${e.name} ${hint}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
