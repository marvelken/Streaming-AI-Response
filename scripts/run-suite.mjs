// Usage: node scripts/run-suite.mjs <suite> <spec> [KEY=VALUE ...]
// Starts the server with the given env, makes sure `vite preview` is up, runs the Playwright spec,
// stops the server, and consolidates results/raw/<suite>/*.json into results/<suite>.json.
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';

const [suite, spec, ...kv] = process.argv.slice(2);
const extraEnv = Object.fromEntries(kv.map((s) => s.split(/=(.*)/s).slice(0, 2)));
const PORT = extraEnv.PORT ?? process.env.PORT ?? '8791';
const env = { ...process.env, ...extraEnv, PORT, SUITE: suite };
const log = (section, line) => spawnSync('node', ['scripts/log.mjs', section, '--note', line], { stdio: 'inherit' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function up(url) {
  try { return (await fetch(url)).ok; } catch { return false; }
}
async function waitUp(url, ms = 20000) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await up(url)) return true; await sleep(200); }
  throw new Error(`not up: ${url}`);
}

if (!(await up('http://localhost:4173/rq.html'))) {
  const p = spawn('npx', ['vite', 'preview', '--config', 'web/vite.config.ts', '--port', '4173', '--strictPort'], { env, stdio: 'ignore', detached: true });
  p.unref();
  await waitUp('http://localhost:4173/rq.html');
  log('Test runs', `- Started \`vite preview --config web/vite.config.ts --port 4173 --strictPort\` (production build) for suite \`${suite}\`.`);
}

if (await up(`http://localhost:${PORT}/api/health`)) throw new Error(`a server is already running on ${PORT}; stop it first`);
const server = spawn('npx', ['tsx', 'server/index.ts'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));
await waitUp(`http://localhost:${PORT}/api/health`);
const health = await (await fetch(`http://localhost:${PORT}/api/health`)).json();

// KEEP_RAW=1 keeps earlier raw runs (used to rerun single failed runs with GREP).
if (extraEnv.KEEP_RAW !== '1') rmSync(`results/raw/${suite}`, { recursive: true, force: true });
const envDesc = kv.length ? kv.join(' ') + ' ' : '';
const grep = extraEnv.GREP ? ['--grep', extraEnv.GREP] : [];
const cmd = `${envDesc}npx playwright test ${spec}${grep.length ? ` --grep "${extraEnv.GREP}"` : ''}`;
const started = Date.now();
const r = spawnSync('npx', ['playwright', 'test', spec, ...grep], { env, stdio: 'inherit' });
const code = r.status ?? 1;
server.kill('SIGTERM');
await sleep(500);

const dir = `results/raw/${suite}`;
const existing = existsSync(`results/${suite}.json`) ? JSON.parse(readFileSync(`results/${suite}.json`, 'utf8')) : null;
const runs = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))) : [];
writeFileSync(`results/${suite}.json`, JSON.stringify({ suite, spec, env: extraEnv, server: health, playwrightExitCode: code, ...(extraEnv.KEEP_RAW === '1' && existing ? { earlierInvocations: [...(existing.earlierInvocations ?? []), { env: existing.env, playwrightExitCode: existing.playwrightExitCode, wallClockMs: existing.wallClockMs }] } : {}), wallClockMs: Date.now() - started, runs }, null, 2));
writeFileSync(`results/raw/${suite}.server.log`, serverLog);
log('Test runs', `- \`${cmd}\` (suite \`${suite}\`, server health ${JSON.stringify(health)}) exit ${code}. Raw runs saved: ${runs.length}, consolidated into \`results/${suite}.json\`. Server log: \`results/raw/${suite}.server.log\`.`);
process.exit(code);
