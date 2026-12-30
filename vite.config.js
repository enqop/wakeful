import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { api } from './bin/serve.mjs';

export default defineConfig({
  base: './', // so that the built page also works in a folder
  resolve: { alias: { '@': fileURLToPath(new URL('./src/ui', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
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
  build: { chunkSizeWarningLimit: 1500 },
});
