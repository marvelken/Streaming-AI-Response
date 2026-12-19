// Compares the one-run spot checks on the final server code with the full suites. Writes results/check-newserver.json.
import { readFileSync, writeFileSync } from 'node:fs';
const L = (n) => JSON.parse(readFileSync(`results/${n}.json`, 'utf8')).runs;
const key2 = (r) => [r.serverSawAbort, r.firstCallOutcomeAfter3s, r.reopen.finalState, r.extraModelCallsAfterReopen].join('/');
const key5 = (r) => [r.finalShows, r.modelCalls].join('/');
const rows = [];
for (const [check, full, key] of [['check-newserver-t2', 't2-cancel', key2], ['check-newserver-t5', 't5-errors', key5]]) {
  for (const c of L(check)) {
    const fullKeys = [...new Set(L(full).filter((r) => r.lib === c.lib && r.config === c.config).map(key))];
    rows.push({ suite: full, lib: c.lib, config: c.config, check: key(c), full: fullKeys, matches: fullKeys.includes(key(c)) });
  }
}
writeFileSync('results/check-newserver.json', JSON.stringify({ fields: { t2: 'serverSawAbort/firstCallOutcomeAfter3s/finalState/extraModelCalls', t5: 'finalShows/modelCalls' }, rows }, null, 2));
console.log(rows.map((r) => `${r.suite} ${r.lib} ${r.config} ${r.matches ? 'MATCH' : 'DIFF'} ${r.check} vs ${r.full.join(' | ')}`).join('\n'));
