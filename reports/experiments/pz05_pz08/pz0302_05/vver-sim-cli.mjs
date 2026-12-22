// vver-sim-cli.mjs v1.0.0
import fs from 'node:fs';
const VERSION = '1.0.0';
const args = process.argv.slice(2);
if (args.includes('--version')) {
  console.log('vver-1200-sim ' + VERSION);
  process.exit(0);
}
const confIdx = args.indexOf('--config');
const confPath = confIdx >= 0 ? args[confIdx + 1] : './vver-sim.conf';
let port = 3000, throttleMs = 70, source = 'default', warnings = [];
if (fs.existsSync(confPath)) {
  const lines = fs.readFileSync(confPath, 'utf8').split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const [k, v] = line.split('=');
    if (k === 'ws_port') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1024 || n > 65535) {
        warnings.push('WARN line ' + (idx + 1) + ': invalid ws_port="' + v + '", fallback to default 3000');
      } else {
        port = n; source = 'file';
      }
    } else if (k === 'throttle_ms') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 10 || n > 1000) {
        warnings.push('WARN line ' + (idx + 1) + ': invalid throttle_ms="' + v + '", fallback to 70');
      } else {
        throttleMs = n;
      }
    }
  });
} else {
  warnings.push('WARN: config file not found at ' + confPath + ', using defaults');
}
if (process.env.VVER_WS_PORT) {
  const n = Number(process.env.VVER_WS_PORT);
  if (Number.isInteger(n) && n >= 1024 && n <= 65535) {
    port = n; source = 'env';
  }
}
if (args.includes('--diag')) {
  for (const w of warnings) console.log('[DIAG] ' + w);
  console.log('[DIAG] version=' + VERSION + ' ws_port=' + port + ' throttle_ms=' + throttleMs + ' source=' + source + ' status=' + (warnings.length ? 'DEGRADED_FALLBACK' : 'OK'));
  process.exit(0);
}
console.log('vver-1200-sim ' + VERSION + ' ready on ws://127.0.0.1:' + port);
