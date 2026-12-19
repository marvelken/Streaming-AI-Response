import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const api = `http://localhost:${process.env.PORT ?? 8791}`;
// React strips <Profiler> callbacks from production builds. The test build aliases
// react-dom/client to React's profiling build so window.__renders is filled.
// NO_PROFILING=1 builds the normal production bundle (used for bundle-size numbers).
const profiling = process.env.NO_PROFILING !== '1';

export default defineConfig({
  root: r('.'),
  plugins: [react()],
  resolve: profiling ? { alias: [{ find: /^react-dom\/client$/, replacement: 'react-dom/profiling' }] } : {},
  build: {
    outDir: process.env.OUT_DIR ?? r('./dist'),
    emptyOutDir: true,
    manifest: true,
    rolldownOptions: {
      input: { rq: r('./rq.html'), swr: r('./swr.html'), rtk: r('./rtk.html'), baseline: r('./baseline.html') },
    },
  },
  server: { proxy: { '/api': api } },
  preview: { proxy: { '/api': api } },
});
