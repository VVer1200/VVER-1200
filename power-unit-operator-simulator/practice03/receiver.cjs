const net = require('node:net');
const server = net.createServer(socket => {
  let pending = Buffer.alloc(0);
  console.log('Connected, PID:', process.pid);
  socket.on('data', chunk => {
    console.log('Read bytes:', chunk.length);
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= 4) {
      const size = pending.readUInt32BE(0);
      if (!size || size > 4096) return socket.destroy(new Error('Invalid length'));
      if (pending.length < size + 4) return;
      try { console.log('Frame:', JSON.parse(pending.subarray(4, size + 4).toString('utf8'))); }
      catch (e) { return socket.destroy(e); }
      pending = pending.subarray(size + 4);
    }
  });
  socket.on('end', () => {
    console.log(pending.length ? 'Incomplete frame' : 'EOF');
    if (pending.length) process.exitCode = 1;
  });
  socket.on('error', e => { console.error(e.message); process.exitCode = 1; });
  socket.on('close', () => { console.log('Socket closed'); server.close(); });
  process.once('SIGINT', () => socket.destroy());
});
server.on('error', e => { console.error(e.message); process.exitCode = 1; });
server.listen(5050, '127.0.0.1', () => console.log('Receiver PID:', process.pid));
