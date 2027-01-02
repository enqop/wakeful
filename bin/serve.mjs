#!/usr/bin/env node
// A small static server. It also keeps the logbook in .wakeful/logbook.json, so
// that the command line and Claude Code can see what you have been working on.
// It listens on this machine only.

import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isBook } from '../src/content/book.js';
import { isSession } from '../src/content/session.js';
import { book, dropSession, keepBook, keepSession, root } from '../src/cli/files.js';

const SITE = join(root, 'dist'); // what `npm run build` makes

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

const reply =
  (req, res) =>
  (code, body, type = 'text/plain; charset=utf-8') => {
    // The names of built files change with their contents, so a browser may keep them.
    const keep = code === 200 && /^\/assets\//.test(req.url ?? '');
    res.writeHead(code, {
      'content-type': type,
      'cache-control': keep ? 'max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  };
const failed = (send, e) =>
  send(
    ['ENOENT', 'EISDIR'].includes(e.code)
      ? 404
      : e instanceof SyntaxError || e instanceof URIError || e.code === 'ERR_INVALID_URL'
        ? 400
        : 500,
    'Not found',
  );

/** The logbook and the running incident. Says whether the request was for one of them. */
export async function api(req, res) {
  const send = reply(req, res);
  try {
    const { pathname, search } = new URL(req.url, 'http://localhost');
    if (pathname !== '/api/logbook' && pathname !== '/api/incident') return false;
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || ''))
      return send(403, 'This server is for this machine only.'); // another name that points here is somebody else’s page
    if (req.method === 'GET' && pathname === '/api/logbook')
      return send(200, JSON.stringify(book()), 'application/json');
    if (req.method !== 'POST' && !(req.method === 'DELETE' && pathname === '/api/incident')) return send(405, 'POST');
    // Only this page may write: a form on another site cannot send JSON.
    const from = req.headers.origin;
    if (
      (from && !(URL.canParse(from) && new URL(from).host === req.headers.host)) ||
      (req.method === 'POST' && !/^application\/json/.test(req.headers['content-type'] || ''))
    )
      return send(403, 'no');
    if (req.method === 'DELETE') {
      dropSession();
      return send(204);
    }
    let body = '';
    for await (const c of req) {
      body += c;
      if (body.length > 2e6) return send(413, 'too large');
    }
    const d = JSON.parse(body);
    if (!(pathname === '/api/logbook' ? isBook(d) : isSession(d))) return send(400, 'That is not what goes here.');
    if (pathname === '/api/incident') keepSession(d);
    else keepBook(d, search === '?replace');
    return send(204);
  } catch (e) {
    return failed(send, e);
  }
}

export const server = createServer(async (req, res) => {
  if (await api(req, res)) return;
  const send = reply(req, res);
  try {
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || ''))
      return send(403, 'This server is for this machine only.');
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'GET only');
    const { pathname } = new URL(req.url, 'http://localhost');
    const rel = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '') || 'index.html';
    if (rel.includes('\0') || rel.split(sep).includes('..')) return send(404, 'Not found');
    return send(200, await readFile(join(SITE, rel)), TYPES[extname(rel)] || 'application/octet-stream');
  } catch (e) {
    return failed(send, e);
  }
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!existsSync(join(SITE, 'index.html'))) {
    console.error('The site is not built yet. Run: npm install && npm start');
    process.exit(1);
  }
  const want = Number(process.env.PORT || 4173);
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE' && !process.env.PORT) server.listen(0, '127.0.0.1');
    else {
      console.error(e.message);
      process.exit(1);
    }
  });
  server.listen(want, '127.0.0.1', () => {});
  server.on('listening', () =>
    console.log(`Wakeful is awake: http://127.0.0.1:${server.address().port}\nCtrl+C to stop.`),
  );
}
