import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const PORT = '18080';
const url = `http://127.0.0.1:${PORT}`;

test('it sells a ticket, says what it cannot find, and closes politely', async () => {
  const shop = spawn(process.execPath, ['shop.mjs'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT, DATABASE_URL: '' },
  });
  await once(shop.stdout, 'data');

  assert.match(await (await fetch(url)).text(), /120 seats left/);
  assert.equal((await fetch(`${url}/buy`, { method: 'POST' })).status, 201);
  assert.match(await (await fetch(url)).text(), /119 seats left/);
  assert.equal((await fetch(`${url}/nope`)).status, 404);
  assert.match(await (await fetch(`${url}/metrics`)).text(), /http_requests_total\{code="201"\} 1/);

  shop.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await fetch(`${url}/readyz`)).status, 503); // no new visitors, please
  assert.equal((await fetch(url)).status, 200); // but whoever is here gets an answer
  const [code] = await once(shop, 'exit');
  assert.equal(code, 0);
});
