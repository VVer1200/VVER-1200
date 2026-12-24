import { spawn, execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getTcp(port) {
  try {
    const cmd = `Get-NetTCPConnection -LocalPort ${port} -ErrorAction SilentlyContinue | Select-Object LocalAddress,LocalPort,RemoteAddress,RemotePort,State,OwningProcess | ConvertTo-Json -Compress`;
    const out = execSync(`powershell -NoProfile -Command "${cmd}"`, { encoding: 'utf8' }).trim();
    return out ? JSON.parse(out) : [];
  } catch {
    return [];
  }
}

async function runCase(title, port, senderArgs, receiverArgs) {
  console.log(`\n=== ${title} ===`);
  const rx = spawn('node', [path.join(__dirname, 'pz03-ipc-receiver.mjs'), String(port), ...receiverArgs], { stdio: 'pipe' });
  rx.stdout.on('data', (d) => process.stdout.write(d));
  await new Promise((r) => setTimeout(r, 350));

  const tx = spawn('node', [path.join(__dirname, 'pz03-ipc-sender.mjs'), String(port), ...senderArgs], { stdio: 'pipe' });
  tx.stdout.on('data', (d) => process.stdout.write(d));

  await new Promise((r) => setTimeout(r, 90));
  if (senderArgs[0] === 'chunked') {
    const conns = getTcp(port);
    const list = Array.isArray(conns) ? conns : [conns];
    console.log(`[OS Get-NetTCPConnection port=${port}]`);
    for (const c of list) {
      if (c && c.OwningProcess) {
        console.log(`  PID=${c.OwningProcess} ${c.LocalAddress}:${c.LocalPort} -> ${c.RemoteAddress}:${c.RemotePort} State=${c.State}`);
      }
    }
  }

  await Promise.all([
    new Promise((r) => rx.on('close', r)),
    new Promise((r) => setTimeout(() => { if (!tx.killed) tx.kill(); r(); }, 1000)),
  ]);
}

async function main() {
  const mode = process.argv[2] || 'all';
  if (mode === 'obs' || mode === 'all') {
    await runCase('НАБЛЮДЕНИЕ ОБМЕНА (2 ПРОЦЕССА, CHUNKED КАДР)', 4133, ['chunked'], []);
  }
  if (mode === 'close' || mode === 'all') {
    await runCase('1) ЗАКРЫЛ ПЕРЕДАТЧИК (EOF)', 4134, ['normal'], []);
    await runCase('2) ОБРЫВ ПОСРЕДИ КАДРА', 4135, ['mid_frame'], []);
    await runCase('3) ЗАКРЫЛ ПРИЁМНИК (ECONNRESET)', 4136, ['keep_open'], ['1']);
  }
}

main();
