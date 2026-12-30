import { createServer } from 'node:http';
import { openStore } from './store.mjs';

const { PORT = 8080, DATABASE_URL, VERSION = 'dev' } = process.env;
const store = await openStore(DATABASE_URL);
const answers = {}; // how many of each kind, for /metrics
let closing = false;

const log = (line) => console.log(JSON.stringify({ at: new Date(), version: VERSION, ...line }));

async function answer(what) {
  if (what === 'GET /') return [200, `The Night Herons, tonight. ${await store.left()} seats left.\n`];
  if (what === 'POST /buy') return (await store.sell()) ? [201, 'One ticket for you.\n'] : [409, 'Sold out.\n'];
  if (what === 'GET /livez') return [200, 'alive\n'];
  if (what === 'GET /readyz') return closing ? [503, 'closing\n'] : [200, 'ready\n'];
  if (what === 'GET /metrics') return [200, metrics()];
  return [404, 'There is no such page.\n'];
}

const metrics = () =>
  ['# TYPE http_requests_total counter']
    .concat(Object.entries(answers).map(([code, n]) => `http_requests_total{code="${code}"} ${n}`))
    .join('\n') + '\n';

const server = createServer(async (request, response) => {
  const began = performance.now();
  const what = `${request.method} ${request.url}`;
  let code = 500;
  let text = 'Something broke on our side.\n';
  try {
    [code, text] = await answer(what);
  } catch (error) {
    log({ level: 'error', what, error: error.message });
  }
  response.writeHead(code, { 'content-type': 'text/plain' }).end(text);
  if (/livez|readyz|metrics/.test(what)) return; // robots, not visitors
  answers[code] = (answers[code] ?? 0) + 1;
  log({ level: 'info', what, code, ms: Math.round(performance.now() - began) });
});

server.listen(PORT, () => log({ level: 'info', what: `listening on ${PORT}` }));

process.on('SIGTERM', () => {
  closing = true; // say "not ready", so that no new visitors are sent here
  setTimeout(() => server.close(() => store.close()), 5000); // then finish the ones we have
});
