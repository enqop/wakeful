// One "pod": a tiny server that can be told to misbehave.
// Visitors use port 8080. Port 8081 is ours:
//   /be?mode=ok|slow|fail|reset|hang|down   change how it behaves
//   /seen                                   what has reached it so far
import { createServer } from 'node:http';

const name = process.env.NAME || 'pod';
const slow = Number(process.env.SLOW_MS || 900);
const normal = Number(process.env.MS || 40);
let mode = 'ok';
let requests = 0;
let connections = 0;
const open = new Set();

const server = createServer((req, res) => {
  requests++;
  req.resume();
  req.on('end', () => {
    if (mode === 'reset') {
      req.socket.destroy();
      return;
    } // it got the request, then died
    if (mode === 'hang') return; // it got the request, and will never answer
    const code = mode === 'fail' ? 500 : 200;
    const wait = mode === 'fail' ? 1 : mode === 'slow' ? slow : normal;
    setTimeout(
      () => {
        res.writeHead(code, { 'x-pod': name, 'content-type': 'text/plain' });
        res.end(`${name} ${req.method} ${req.url}\n`);
      },
      wait * (0.8 + Math.random() * 0.4),
    );
  });
});
server.keepAliveTimeout = 65000;
server.on('connection', (s) => {
  connections++;
  open.add(s);
  s.on('close', () => open.delete(s));
});
server.listen(8080, '0.0.0.0');

createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  res.setHeader('connection', 'close');
  if (url.pathname === '/be') {
    mode = url.searchParams.get('mode') || 'ok';
    requests = 0;
    connections = 0;
    // "down" is a crashed process on a healthy machine: the kernel answers "connection refused".
    if (mode === 'down') {
      server.close();
      for (const s of open) s.destroy();
    } else if (!server.listening) server.listen(8080, '0.0.0.0');
  }
  res.end(JSON.stringify({ name, mode, requests, connections }));
}).listen(8081, '0.0.0.0');
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
