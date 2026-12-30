#!/usr/bin/env node
// A small static server. It also keeps the logbook in .potoo/logbook.json, so
// that the command line and Claude Code can see what you have been working on.
// It listens on this machine only.

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fresh, isBook, merge } from '../src/content/book.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const home = process.env.POTOO_HOME || join(root, '.potoo');
const book = join(home, 'logbook.json');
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
const OPEN = ['index.html', 'src', 'css', 'fonts', 'docs']; // nothing else is served

export const server = createServer(async (req, res) => {
  const send = (code, body, type = 'text/plain; charset=utf-8') => {
    res.writeHead(code, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  try {
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || ''))
      return send(403, 'This server is for this machine only.'); // another name that points here is somebody else’s page
    const { pathname, search } = new URL(req.url, 'http://localhost');
    if (pathname === '/api/logbook') {
      if (req.method === 'GET') return send(200, await readFile(book, 'utf8').catch(() => 'null'), 'application/json');
      if (req.method !== 'POST') return send(405, 'GET or POST');
      // Only this page may write: a form on another site cannot send JSON.
      const from = req.headers.origin;
      if (
        (from && new URL(from).host !== req.headers.host) ||
        !/^application\/json/.test(req.headers['content-type'] || '')
      )
        return send(403, 'no');
      let body = '';
      for await (const c of req) {
        body += c;
        if (body.length > 2e6) return send(413, 'too large');
      }
      let b = JSON.parse(body);
      if (!isBook(b)) return send(400, 'not a logbook');
      if (search !== '?replace') {
        const was = JSON.parse(await readFile(book, 'utf8').catch(() => 'null'));
        b = merge(isBook(was) ? was : fresh(), b);
      } // the command line writes here too
      await mkdir(home, { recursive: true });
      await writeFile(book, JSON.stringify(b, null, 2));
      return send(204);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'GET only');
    const rel = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '') || 'index.html';
    if (rel.includes('\0') || rel.split(sep).includes('..') || !OPEN.includes(rel.split(sep)[0]))
      return send(404, 'Not found');
    return send(200, await readFile(join(root, rel)), TYPES[extname(rel)] || 'application/octet-stream');
  } catch (e) {
    return send(
      ['ENOENT', 'EISDIR'].includes(e.code) ? 404 : e instanceof SyntaxError || e instanceof URIError ? 400 : 500,
      'Not found',
    );
  }
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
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
    console.log(`Potoo is awake: http://127.0.0.1:${server.address().port}\nCtrl+C to stop.`),
  );
}
