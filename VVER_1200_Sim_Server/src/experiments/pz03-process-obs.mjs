import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from '../../node_modules/ws/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverDir = path.resolve(__dirname, '../..');

function getProcessObs(pid) {
  const ps = `
    $p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue;
    $tcp = Get-NetTCPConnection -OwningProcess ${pid} -ErrorAction SilentlyContinue | Select-Object LocalAddress,LocalPort,RemoteAddress,RemotePort,State;
    [PSCustomObject]@{
      Id = $p.Id;
      Threads = $p.Threads.Count;
      WorkingSetMB = [math]::Round($p.WorkingSet64 / 1MB, 2);
      PrivateMB = [math]::Round($p.PrivateMemorySize64 / 1MB, 2);
      Handles = $p.HandleCount;
      CPU_s = [math]::Round($p.CPU, 3);
      TCP = @($tcp)
    } | ConvertTo-Json -Depth 4 -Compress
  `;
  const out = execSync(`powershell -NoProfile -Command "${ps.replace(/\r?\n/g, ' ')}"`, { encoding: 'utf8' });
  return JSON.parse(out.trim());
}

async function main() {
  const serverProc = spawn('node', ['dist/server.js'], { cwd: serverDir, stdio: 'pipe' });
  await new Promise((r) => setTimeout(r, 1500));
  const pid = serverProc.pid;
  const s1 = getProcessObs(pid);

  const ws = new WebSocket('ws://localhost:3000');
  let frames = 0;
  await new Promise((resolve, reject) => {
    ws.on('open', () => {
      ws.send(JSON.stringify({ action: 'TOGGLE_RCP', index: 1, value: false }));
    });
    ws.on('message', () => {
      frames++;
      if (frames === 30) resolve();
    });
    ws.on('error', reject);
  });
  const s2 = getProcessObs(pid);

  ws.close();
  await new Promise((r) => setTimeout(r, 1000));
  const s3 = getProcessObs(pid);
  serverProc.kill();

  const result = {
    timestamp: new Date().toISOString(),
    nodeVersion: process.version,
    pid,
    framesReceived: frames,
    states: [
      { state: 'После запуска (без клиентов)', ...s1 },
      { state: 'Во время сценария (20 Гц + TOGGLE_RCP)', ...s2 },
      { state: 'После завершения (клиент отключён)', ...s3 },
    ],
  };

  const resDir = path.join(__dirname, 'results');
  fs.mkdirSync(resDir, { recursive: true });
  fs.writeFileSync(path.join(resDir, 'pz03_process_obs.json'), JSON.stringify(result, null, 2));

  console.log('=== НАБЛЮДЕНИЕ ПРОЦЕССА VVER_1200_Sim_Server ===');
  console.log(`Node ${process.version} | PID: ${pid}`);
  console.log('Состояние                   | Thr | WS(MiB) | Priv  | Hnd | CPU(s)');
  for (const st of result.states) {
    console.log(`${st.state.slice(0, 27).padEnd(27)} | ${String(st.Threads).padStart(3)} | ${String(st.WorkingSetMB).padStart(7)} | ${String(st.PrivateMB).padStart(5)} | ${String(st.Handles).padStart(3)} | ${String(st.CPU_s).padStart(6)}`);
    for (const c of st.TCP) {
      console.log(`  TCP: ${c.LocalAddress}:${c.LocalPort} -> ${c.RemoteAddress}:${c.RemotePort} [State=${c.State}]`);
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
