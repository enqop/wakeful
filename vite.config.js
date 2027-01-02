import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { api } from './bin/serve.mjs';

// Where the site will be, if that is known: `SITE_URL=https://… npm run build`. Pictures for links
// need a whole address in most programs that show them.
const SITE = process.env.SITE_URL?.replace(/\/$/, '');

/** The licence of the package that a file belongs to, in the package's own words. */
function licence(file) {
  let dir = dirname(file);
  while (!existsSync(join(dir, 'package.json')) || !JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name)
    dir = dirname(dir);
  const { name, version, license } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const text = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  return [
    name,
    `${name} ${version} (${license})\n\n${text ? readFileSync(join(dir, text), 'utf8').trim() : 'No licence text in the package.'}`,
  ];
}

export default defineConfig({
  base: './', // so that the built page also works in a folder
  resolve: { alias: { '@': fileURLToPath(new URL('./src/ui', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    {
      // The names of the lessons, experiments and incidents, without what is in them. While you develop,
      // they come from the course itself, so that a change shows at once.
      name: 'names',
      resolveId: (id) => (id === 'virtual:names' ? `\0${id}` : null),
      async load(id) {
        if (id !== '\0virtual:names') return null;
        if (this.meta.watchMode) return `export { NAMES } from '/src/content/names.js'`;
        const { NAMES } = await import('./src/content/names.js');
        return `export const NAMES = JSON.parse(${JSON.stringify(JSON.stringify(NAMES))})`;
      },
    },
    {
      name: 'site',
      apply: 'build',
      transformIndexHtml: (html) =>
        SITE
          ? html
              .replace('content="./preview.png"', `content="${SITE}/preview.png"`)
              .replace('<meta property="og:type"', `<meta property="og:url" content="${SITE}/" />\n    $&`)
          : html,
      // What the site ships from others, with their licences.
      generateBundle(_, bundle) {
        const files = Object.values(bundle)
          .flatMap((c) => Object.keys(c.modules ?? {}))
          .concat(
            ['@fontsource-variable/mona-sans', '@fontsource-variable/commit-mono', 'tailwindcss'].map((p) =>
              fileURLToPath(new URL(`./node_modules/${p}/package.json`, import.meta.url)),
            ),
          )
          .filter((f) => f.includes('node_modules') && !f.startsWith('\0'));
        const all = new Map(files.map((f) => licence(f.split('?')[0])));
        const own = readFileSync(new URL('./LICENSE', import.meta.url), 'utf8').trim();
        const text = [`Wakeful\n\n${own}`, ...[...all].sort().map(([, x]) => x)].join(`\n\n${'-'.repeat(80)}\n\n`);
        this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: `${text}\n` });
      },
    },
    {
      // The logbook is saved to disk while you develop, too.
      name: 'logbook',
      configureServer: (server) => {
        server.middlewares.use(async (req, res, next) => {
          if (!(await api(req, res))) next();
        });
      },
    },
  ],
  server: { host: '127.0.0.1' },
  build: {
    rolldownOptions: {
      output: {
        // The libraries change less often than the course, so a browser can keep them.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: 'parts', test: /node_modules\/(@base-ui|@floating-ui)\// },
          ],
        },
      },
    },
  },
});
