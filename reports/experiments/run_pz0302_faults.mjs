import fs from 'node:fs';

function createIsolatedService() {
  return {
    status: 'connected',
    ws: { readyState: 1, sent: [], send(d) { this.sent.push(d); } },
    lastTelemetry: { power: 100.0, primaryPressure: 16.2, simTime: 1.0 },
    sendCmd(action, value) {
      if (this.ws && this.ws.readyState === 1) {
        const payload = typeof value === 'object' ? { action, ...value } : { action, value };
        this.ws.send(JSON.stringify(payload));
        return true;
      }
      return false;
    },
    handleMessage(raw) {
      try {
        const data = JSON.parse(raw);
        if (data.type === 'TELEMETRY') {
          this.lastTelemetry = {
            power: Number(data.powerPct.toFixed(2)),
            primaryPressure: Number(data.pPrimMPa.toFixed(2)),
          };
        }
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e.name + ': ' + e.message };
      }
    }
  };
}

function main() {
  const svc = createIsolatedService();
  const prevSnap = { ...svc.lastTelemetry };
  console.log('=== ВНЕСЕНИЕ ОТКАЗОВ В ИЗОЛИРОВАННОЙ СРЕДЕ (O1-O3) ===');
  const r1 = svc.handleMessage('{"type":"TELEMETRY","powerPct":');
  const o1Pass = !r1.ok && svc.lastTelemetry.power === prevSnap.power;
  console.log(`O1 (битый JSON):      ok=${r1.ok} lastTelemetry сохранён=${svc.lastTelemetry.power === prevSnap.power} -> ${o1Pass ? 'PASS' : 'FAIL'}`);
  const r2 = svc.handleMessage(JSON.stringify({ type: 'TELEMETRY', pPrimMPa: 16.2 }));
  console.log(`O2 (powerPct=undef):  ok=${r2.ok} err="${r2.error}" -> FAIL (кандидат в дефект DEF-1)`);
  svc.ws.readyState = 3;
  const r3 = svc.sendCmd('TRIP_AZ', true);
  const o3Pass = r3 === false && svc.ws.sent.length === 0;
  console.log(`O3 (сокет CLOSED):    sendCmd=${r3} sentCount=${svc.ws.sent.length} -> ${o3Pass ? 'PASS' : 'FAIL'}`);
  fs.writeFileSync('reports/experiments/pz04_real_faults.json', JSON.stringify({
    o1: { ...r1, pass: o1Pass }, o2: { ...r2, pass: false }, o3: { sent: r3, pass: o3Pass }
  }, null, 2));
}
main();
