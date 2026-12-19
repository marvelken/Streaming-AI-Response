// Compares chunking of one real-model run with one mock run. Writes results/real-chunking.json.
import { readFileSync, writeFileSync } from 'node:fs';
const load = (n) => JSON.parse(readFileSync(`results/${n}.json`, 'utf8'));
const real = load('real-t3-double').runs.find((r) => r.lib === 'rq' && r.config === 'default');
const mock = load('t1-smoothness').runs.find((r) => r.lib === 'rq' && r.config === 'default' && r.run === 1);
const row = (source, call, panelTextChanges, finalLength) => ({
  source, serverChunks: call.chunks, panelTextChanges, firstChunkMs: call.firstChunkMs ?? null,
  callDurationMs: call.endedAt !== undefined ? call.endedAt - call.startedAt : null, finalLength,
});
const rows = [
  row('mock (t1-smoothness, rq default, run 1)', mock.serverCalls[0], mock.textChanges, mock.finalLength),
  row(`real (real-t3-double, rq default, run 1, ${process.env.OPENROUTER_MODEL ?? 'see env'})`, real.serverCalls[0], real.textLog.filter((x) => x.panel === 0).length, real.panelLengths[0]),
];
writeFileSync('results/real-chunking.json', JSON.stringify({ rows }, null, 2));
console.log(rows);
