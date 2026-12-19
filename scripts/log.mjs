// Usage:
//   node scripts/log.mjs "<Section>" -- <command...>   runs command, logs it with exit code (and tail of output on failure)
//   node scripts/log.mjs "<Section>" --note "text"     appends a note line
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'article.md');
const [section, mode, ...rest] = process.argv.slice(2);

function append(sectionName, text) {
  const md = readFileSync(file, 'utf8');
  const head = `## ${sectionName}\n`;
  const i = md.indexOf(head);
  if (i < 0) throw new Error(`section not found: ${sectionName}`);
  const start = i + head.length;
  const next = md.indexOf('\n## ', start);
  const end = next < 0 ? md.length : next + 1;
  let body = md.slice(start, end).replace(/\n+$/, '\n');
  if (!body.trim()) body = '\n';
  const out = md.slice(0, start) + body + text.replace(/\n+$/, '') + '\n\n' + md.slice(end);
  writeFileSync(file, out);
}

if (mode === '--note') {
  append(section, rest.join(' '));
} else if (mode === '--') {
  const cmd = rest.join(' ');
  const r = spawnSync(cmd, { shell: true, cwd: process.cwd(), encoding: 'utf8', env: process.env, maxBuffer: 1 << 28 });
  process.stdout.write(r.stdout || '');
  process.stderr.write(r.stderr || '');
  const code = r.status ?? 1;
  const rel = path.relative(root, process.cwd()) || '.';
  let entry = `- \`${cmd}\` (cwd: \`${rel}\`) exit ${code}`;
  if (code !== 0) {
    const tail = ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-40).join('\n');
    entry += `\n\n  FAILURE output (last 40 lines):\n\n\`\`\`\n${tail}\n\`\`\``;
  }
  append(section, entry);
  process.exit(code);
} else {
  console.error('bad usage'); process.exit(2);
}
