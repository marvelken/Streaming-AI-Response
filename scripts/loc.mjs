// Counts non-blank, non-comment lines per library folder. Writes results/loc.json.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

function countLines(src) {
  let inBlock = false, n = 0;
  for (const raw of src.split('\n')) {
    let line = raw.trim();
    if (inBlock) {
      if (line.includes('*/')) { inBlock = false; line = line.slice(line.indexOf('*/') + 2).trim(); } else continue;
    }
    if (line.startsWith('/*')) {
      if (!line.includes('*/')) { inBlock = true; continue; }
      line = line.slice(line.indexOf('*/') + 2).trim();
    }
    if (!line || line.startsWith('//')) continue;
    n++;
  }
  return n;
}

const out = { method: 'non-blank lines that are not // or /* */ comments, per file', folders: {} };
for (const lib of ['rq', 'swr', 'rtk', 'baseline', 'shared']) {
  const dir = `web/src/${lib}`;
  const files = readdirSync(dir).filter((f) => /\.(ts|tsx)$/.test(f)).sort();
  const perFile = Object.fromEntries(files.map((f) => [`${dir}/${f}`, countLines(readFileSync(`${dir}/${f}`, 'utf8'))]));
  out.folders[lib] = { files: perFile, total: Object.values(perFile).reduce((a, b) => a + b, 0) };
}
// SWR workaround variant: its own file, plus the lines in SummaryPanel.tsx/main.tsx that exist only for it.
const swrPanel = readFileSync('web/src/swr/SummaryPanel.tsx', 'utf8');
const swrMain = readFileSync('web/src/swr/main.tsx', 'utf8');
const wrapperLines = (src) => {
  const s = src.indexOf('export function SummaryPanelWorkaround');
  if (s < 0) return 0;
  return countLines(src.slice(s, src.indexOf('\n}\n', s) + 3)) + (src.includes("import { useSummaryCached }") ? 1 : 0);
};
const mainLines = swrMain.split('\n').filter((l) => /workaround|Workaround/.test(l)).length;
out.swrWorkaroundExtra = {
  'web/src/swr/useSummaryCached.ts': out.folders.swr.files['web/src/swr/useSummaryCached.ts'],
  'web/src/swr/SummaryPanel.tsx (SummaryPanelWorkaround + its import)': wrapperLines(swrPanel),
  'web/src/swr/main.tsx (lines mentioning the workaround)': mainLines,
};
out.swrWorkaroundExtra.total = Object.values(out.swrWorkaroundExtra).reduce((a, b) => a + b, 0);
out.folders.swr.totalWithoutWorkaround = out.folders.swr.total - out.swrWorkaroundExtra.total;
// React Query array (default) variant lives next to the reducer variant; count it separately too.
const fnLines = (src, name) => {
  const s = src.indexOf(`export function ${name}`);
  return s < 0 ? 0 : countLines(src.slice(s, src.indexOf('\n}\n', s) + 3));
};
const rqHook = readFileSync('web/src/rq/useSummary.ts', 'utf8');
const rqPanel = readFileSync('web/src/rq/SummaryPanel.tsx', 'utf8');
const rqMain = readFileSync('web/src/rq/main.tsx', 'utf8');
out.rqArrayVariantExtra = {
  'web/src/rq/useSummary.ts (useSummaryChunks)': fnLines(rqHook, 'useSummaryChunks'),
  'web/src/rq/SummaryPanel.tsx (SummaryPanelChunks)': fnLines(rqPanel, 'SummaryPanelChunks'),
  'web/src/rq/main.tsx (lines mentioning the array variant)': rqMain.split('\n').filter((l) => /chunks|Chunks/.test(l)).length,
};
out.rqArrayVariantExtra.total = Object.values(out.rqArrayVariantExtra).reduce((a, b) => a + b, 0);
out.folders.rq.totalWithoutArrayVariant = out.folders.rq.total - out.rqArrayVariantExtra.total;
writeFileSync('results/loc.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
