import net from 'node:net';

const MAX_FRAME = 65536;
const port = Number(process.argv[2] || 4123);
const closeAfter = Number(process.argv[3] || 0);

const server = net.createServer((sock) => {
  console.log(`[RECEIVER PID=${process.pid}] client connected from ${sock.remoteAddress}:${sock.remotePort}`);
  let acc = Buffer.alloc(0);
  let received = 0;

  sock.on('data', (chunk) => {
    console.log(`[RECEIVER] read ${chunk.length} bytes`);
    acc = Buffer.concat([acc, chunk]);

    while (acc.length >= 4) {
      const len = acc.readUInt32BE(0);
      if (len === 0 || len > MAX_FRAME) {
        console.log(`[RECEIVER] ERR_FRAME_LIMIT len=${len} > ${MAX_FRAME}, closing`);
        sock.destroy();
        return;
      }
      if (acc.length < 4 + len) break; // ждём остальные байты кадра

      const body = acc.subarray(4, 4 + len).toString('utf8');
      acc = acc.subarray(4 + len);
      const msg = JSON.parse(body);
      received++;
      console.log(`[RECEIVER] decoded frame #${received}: seq=${msg.seq} type=${msg.type}`);

      if (closeAfter > 0 && received >= closeAfter) {
        console.log(`[RECEIVER] closing socket intentionally after ${received} frames`);
        sock.destroy();
        setTimeout(() => { server.close(() => process.exit(0)); }, 150);
        return;
      }
    }
  });

  sock.on('end', () => {
    if (acc.length > 0) {
      console.log(`[RECEIVER] ERR_TRUNCATED_FRAME: EOF inside frame (${acc.length} trailing bytes)`);
    } else {
      console.log(`[RECEIVER] clean EOF (0 trailing bytes), total frames=${received}`);
    }
    server.close(() => process.exit(0));
  });

  sock.on('error', (err) => {
    console.log(`[RECEIVER] socket error: ${err.code || err.message} (trailing=${acc.length})`);
    server.close(() => process.exit(0));
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[RECEIVER PID=${process.pid}] listening on 127.0.0.1:${port}`);
});
