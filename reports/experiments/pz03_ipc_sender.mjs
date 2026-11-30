import net from 'node:net';

const MAX_FRAME = 65536;
const host = '127.0.0.1';
const port = Number(process.argv[2] || 4123);
const mode = process.argv[3] || 'normal';

function encodeFrame(obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  if (body.length > MAX_FRAME) throw new Error(`Frame too large: ${body.length}`);
  const header = Buffer.allocUnsafe(4);
  header.writeUInt32BE(body.length, 0);
  return Buffer.concat([header, body]);
}

const frames = [
  { seq: 1, type: 'TELEMETRY', powerPct: 100.0, pPrimMPa: 16.2 },
  { seq: 2, type: 'ALARM', id: 'LAMP_RCP2_OFF', active: true },
  { seq: 3, type: 'TELEMETRY', powerPct: 98.4, pPrimMPa: 16.15 },
];

const sock = net.connect({ host, port }, async () => {
  console.log(`[SENDER PID=${process.pid}] connected to ${host}:${port} (mode=${mode})`);
  sock.on('error', (err) => {
    console.log(`[SENDER PID=${process.pid}] write/socket error: ${err.code || err.message}`);
  });

  if (mode === 'normal') {
    for (const f of frames) {
      const buf = encodeFrame(f);
      sock.write(buf);
      console.log(`[SENDER] write frame seq=${f.seq} (${buf.length} bytes)`);
    }
    sock.end();
  } else if (mode === 'chunked') {
    const f1 = encodeFrame(frames[0]);
    for (let i = 0; i < f1.length; i += 11) {
      const part = f1.subarray(i, i + 11);
      sock.write(part);
      console.log(`[SENDER] write chunk offset=${i} len=${part.length}`);
      await new Promise((r) => setTimeout(r, 40));
    }
    sock.write(encodeFrame(frames[1]));
    sock.end();
  } else if (mode === 'mid_frame') {
    const f1 = encodeFrame(frames[0]);
    sock.write(f1.subarray(0, 12));
    console.log(`[SENDER] write partial frame (12/${f1.length} bytes) and destroy()`);
    setTimeout(() => sock.destroy(), 50);
  } else if (mode === 'keep_open') {
    let i = 1;
    const t = setInterval(() => {
      if (sock.destroyed) { clearInterval(t); return; }
      const buf = encodeFrame({ seq: i++, type: 'TELEMETRY', powerPct: 100.0 });
      sock.write(buf, (err) => {
        if (err) console.log(`[SENDER] write failed: ${err.code || err.message}`);
      });
    }, 80);
  }
});
