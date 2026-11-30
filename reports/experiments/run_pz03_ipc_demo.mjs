import { spawn, execSync } from 'node:child_process';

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
  const rx = spawn('node', ['reports/experiments/pz03_ipc_receiver.mjs', String(port), ...receiverArgs], { stdio: 'pipe' });
  rx.stdout.on('data', (d) => process.stdout.write(d));
  await new Promise((r) => setTimeout(r, 350));

  const tx = spawn('node', ['reports/experiments/pz03_ipc_sender.mjs', String(port), ...senderArgs], { stdio: 'pipe' });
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
  const mode = process.argv[2] || 'obs';
  if (mode === 'obs') {
    await runCase('НАБЛЮДЕНИЕ ОБМЕНА (2 ПРОЦЕССА, CHUNKED КАДР)', 4123, ['chunked'], []);
  } else {
    await runCase('1) ЗАКРЫЛ ПЕРЕДАТЧИК (EOF)', 4124, ['normal'], []);
    await runCase('2) ОБРЫВ ПОСРЕДИ КАДРА', 4125, ['mid_frame'], []);
    await runCase('3) ЗАКРЫЛ ПРИЁМНИК (ECONNRESET)', 4126, ['keep_open'], ['1']);
  }
}

main();
