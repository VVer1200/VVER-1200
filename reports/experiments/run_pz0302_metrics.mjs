import fs from 'node:fs';

const srcOrig = fs.readFileSync('power-unit-operator-simulator/src/services/simulatorService.js', 'utf8');
const mStart = srcOrig.indexOf('_handleTelemetry(data) {');
const mEnd = srcOrig.indexOf('// Подписки', mStart);
const fragment1 = srcOrig.slice(mStart, mEnd);

function analyzeMetrics(code) {
  const keywords = /\b(if|for|const|let|var|return|else|throw|try|catch)\b/g;
  const ops = /(===|!==|>=|<=|\?\?|&&|\|\||\.\.\.|[=+\-<>!])/g;
  const calls = /\b([A-Za-z_$][\w$]*)\s*\(/g;

  const opCounts = new Map();
  const addOp = (k) => opCounts.set(k, (opCounts.get(k) || 0) + 1);
  for (const m of code.matchAll(keywords)) addOp(m[1]);
  for (const m of code.matchAll(ops)) addOp(m[1]);
  for (const m of code.matchAll(calls)) {
    if (!['if', 'for', 'catch'].includes(m[1])) addOp(`${m[1]}()`);
  }

  const cleaned = code.replace(/\/\/.*$/gm, '');
  const idents = [...cleaned.matchAll(/\b[A-Za-z_$][\w$]*\b/g)].map((m) => m[0]);
  const kwSet = new Set(['if', 'for', 'const', 'let', 'var', 'return', 'else', 'throw', 'try', 'catch', 'true', 'false', 'null', 'undefined']);
  const operandCounts = new Map();
  const addOpnd = (k) => operandCounts.set(k, (operandCounts.get(k) || 0) + 1);
  for (const id of idents) {
    if (!kwSet.has(id) && !opCounts.has(`${id}()`)) addOpnd(id);
  }
  for (const m of cleaned.matchAll(/\b\d+(\.\d+)?\b/g)) addOpnd(m[0]);
  for (const m of cleaned.matchAll(/'[^']*'/g)) addOpnd(m[0]);

  const n1 = opCounts.size, N1 = [...opCounts.values()].reduce((a, b) => a + b, 0);
  const n2 = operandCounts.size, N2 = [...operandCounts.values()].reduce((a, b) => a + b, 0);
  const n = n1 + n2, N = N1 + N2, V = N * Math.log2(n), D = (n1 / 2) * (N2 / n2), E = D * V, B = V / 3000;
  const cc = 1 + (cleaned.match(/\bif\b/g) || []).length + (cleaned.match(/\bfor\b/g) || []).length + (cleaned.match(/&&|\|\||\?\?/g) || []).length;
  return { n1, N1, n2, N2, n, N, V, D, E, B, cc };
}

const m1 = analyzeMetrics(fragment1);
const fixedSrc = fs.readFileSync('reports/experiments/simulatorService.fixed.js', 'utf8');
const f2Start = fixedSrc.indexOf('_handleTelemetry(data) {');
const f2End = fixedSrc.indexOf('// Подписки', f2Start);
const fragment2 = fixedSrc.slice(f2Start, f2End > f2Start ? f2End : f2Start + 2500);
const m2 = analyzeMetrics(fragment2);

console.log('=== МЕТРИКИ ХОЛСТЕДА И ЦИКЛОМАТИЧЕСКАЯ СЛОЖНОСТЬ ===');
console.log('Правило: тело функции, операторы (kw, знаки, вызовы), CC = 1 + if/for/&&/||/??');
console.log('------------------------------------------------------------------------');
console.log('Величина                    | _handleTel (до) | _handleTel (после)');
console.log('------------------------------------------------------------------------');
const rows = [
  ['n1 (уник. операторы)', m1.n1, m2.n1],
  ['N1 (всего операторов)', m1.N1, m2.N1],
  ['n2 (уник. операнды)', m1.n2, m2.n2],
  ['N2 (всего операндов)', m1.N2, m2.N2],
  ['n = n1 + n2 (словарь)', m1.n, m2.n],
  ['N = N1 + N2 (длина)', m1.N, m2.N],
  ['V = N * log2(n) (объём)', m1.V.toFixed(1), m2.V.toFixed(1)],
  ['D (трудность)', m1.D.toFixed(2), m2.D.toFixed(2)],
  ['E (усилия)', Math.round(m1.E), Math.round(m2.E)],
  ['B = V / 3000 (оценка)', m1.B.toFixed(3), m2.B.toFixed(3)],
  ['Цикломатич. сложность CC', m1.cc, m2.cc],
];
for (const [name, v1, v2] of rows) {
  console.log(`${name.padEnd(27)} | ${String(v1).padStart(15)} | ${String(v2).padStart(18)}`);
}

fs.writeFileSync('reports/experiments/pz0302_real_metrics.json', JSON.stringify({ fragment1: m1, fragment2: m2 }, null, 2));
