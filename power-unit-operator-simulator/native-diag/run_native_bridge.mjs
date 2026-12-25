#!/usr/bin/env node
/**
 * Мост между веб-интерфейсом инструктора (power-unit-operator-simulator)
 * и нативной диагностической утилитой vver_diag_debug (C + x86-64 asm в WSL2 Ubuntu).
 */
import { execFileSync } from 'node:child_process';

const syntheticFrames = [
  { ts: '10:00:00.050', powerPct: 98.0 },
  { ts: '10:00:00.100', powerPct: 101.5 },
  { ts: '10:00:00.150', powerPct: 103.0 },
  { ts: '10:00:00.200', powerPct: 106.5 },
  { ts: '10:00:00.250', powerPct: 108.5 }
];

const scaledInput = syntheticFrames.map((f) => Math.round(f.powerPct * 10)).join(' ') + '\n';
const wslBin = '/mnt/d/4 курс/Кафтан Д.Ю/VVER-1200/power-unit-operator-simulator/native-diag/vver_diag_debug';

const stdout = execFileSync('wsl', ['-d', 'Ubuntu', '--', wslBin, '--stdin'], {
  input: scaledInput,
  encoding: 'utf8',
  stdio: ['pipe', 'pipe', 'ignore']
}).trim();

const parsed = JSON.parse(stdout);
console.log('Node->Native Bridge input (0.1% Nnom):', scaledInput.trim());
console.log('Native x86-64 asm response:', JSON.stringify(parsed));

if (parsed.count !== 5 || parsed.severityScore !== 120) {
  console.error('BRIDGE CHECK FAILED: expected count=5, severityScore=120');
  process.exit(1);
}
console.log('BRIDGE CHECK: PASS');
