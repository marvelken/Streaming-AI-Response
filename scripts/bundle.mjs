// Builds the normal production bundle (no profiling alias) into a temp dir and records
// raw, gzip and brotli size of all JS each entry loads (entry chunk + its static imports).
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';

const outDir = new URL('../web/dist-bundle', import.meta.url).pathname;
execSync(`npx vite build --config web/vite.config.ts`, {
  env: { ...process.env, NO_PROFILING: '1', OUT_DIR: outDir }, stdio: 'inherit',
});
const manifest = JSON.parse(readFileSync(`${outDir}/.vite/manifest.json`, 'utf8'));
function jsFiles(key, seen = new Set()) {
  const e = manifest[key];
  if (!e || seen.has(e.file)) return seen;
  seen.add(e.file);
  for (const i of e.imports ?? []) jsFiles(i, seen);
  return seen;
}
const entries = {};
for (const name of ['rq', 'swr', 'rtk', 'baseline']) {
  const files = [...jsFiles(`${name}.html`)];
  const buf = Buffer.concat(files.map((f) => readFileSync(`${outDir}/${f}`)));
  // Per-file compression (as a server would send them), summed.
  const per = files.map((f) => {
    const b = readFileSync(`${outDir}/${f}`);
    return { file: f, raw: b.length, gzip: gzipSync(b, { level: 9 }).length, brotli: brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length };
  });
  const sum = (k) => per.reduce((a, x) => a + x[k], 0);
  entries[name] = { files: per, raw: sum('raw'), gzip: sum('gzip'), brotli: sum('brotli'), concatenatedRawCheck: buf.length };
}
const vsBaseline = Object.fromEntries(
  ['rq', 'swr', 'rtk'].map((n) => [n, { raw: entries[n].raw - entries.baseline.raw, gzip: entries[n].gzip - entries.baseline.gzip, brotli: entries[n].brotli - entries.baseline.brotli }]),
);
const result = { method: 'sum over JS files loaded by each HTML entry, gzip level 9, brotli quality 11, NO_PROFILING=1 build', entries, vsBaseline };
writeFileSync('results/bundle.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify({ totals: Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, { raw: v.raw, gzip: v.gzip, brotli: v.brotli }])), vsBaseline }, null, 2));
