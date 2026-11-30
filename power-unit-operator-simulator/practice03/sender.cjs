const net = require('node:net');
const mode = process.argv[2] || 'normal';
const socket = net.createConnection(5050, '127.0.0.1');
const delay = ms => new Promise(r => setTimeout(r, ms));
let stopped = false;
function frame(id) {
  const body = Buffer.from(JSON.stringify({id, type:'system', text:'Training journal entry'}));
  const header = Buffer.alloc(4); header.writeUInt32BE(body.length);
  return Buffer.concat([header, body]);
}
function write(data) {
  return new Promise((resolve, reject) => {
    if (stopped || socket.destroyed || !socket.writable) return reject(new Error('Closed'));
    socket.write(data, e => e ? reject(e) : resolve());
  });
}
socket.on('connect', async () => {
  console.log('Sender PID:', process.pid); socket.setNoDelay(true);
  try {
    for (let i=1; i<=3 && !stopped; i++) {
      const data = frame(i);
      if (mode === 'oversize') { const h=Buffer.alloc(4); h.writeUInt32BE(4097); await write(h); break; }
      if (mode === 'partial' && i===2) { await write(data.subarray(0,6)); break; }
      if (mode === 'split' && i===2) { await write(data.subarray(0,2)); await delay(1000); await write(data.subarray(2,10)); await delay(1000); await write(data.subarray(10)); }
      else await write(data);
      console.log('Sent:', i); await delay(4000);
    }
    if (!stopped) socket.end();
  } catch(e) { console.error(e.message); process.exitCode=1; socket.destroy(); }
});
socket.on('end', () => { stopped=true; console.log('Peer EOF'); });
socket.on('error', e => { stopped=true; console.error(e.message); process.exitCode=1; });
socket.on('close', () => { stopped=true; console.log('Socket closed'); });
process.once('SIGINT', () => { stopped=true; socket.end(); });
