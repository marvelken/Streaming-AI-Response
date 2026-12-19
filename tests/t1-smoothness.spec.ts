import { test } from '@playwright/test';
import { combos, RUNS, resetServer, expectedText, openTicket, waitSettled, marks, stats, panelTexts, classify, save, summaryCommits } from './helpers.ts';

for (const c of combos()) {
  for (let run = 1; run <= RUNS; run++) {
    test(`t1 smoothness ${c.lib} ${c.config} run ${run}`, async ({ page }) => {
      await resetServer();
      const expected = await expectedText();
      await page.goto(c.url());
      await openTicket(page);
      const settled = await waitSettled(page, expected);
      await page.waitForTimeout(300);
      const m = await marks(page);
      const s = await stats();
      const [text] = await panelTexts(page);
      save(process.env.SUITE ?? 't1-smoothness', `${c.lib}-${c.config}-run${run}`, {
        lib: c.lib, config: c.config, run, settled,
        timeToFirstChunkMs: m.firstChunkAt !== null ? m.firstChunkAt - m.openedAt! : null,
        timeToFullTextMs: m.doneAt !== null ? m.doneAt - m.openedAt! : null,
        profilerCommits: summaryCommits(m.renders),
        textChanges: m.textLog.length,
        finalState: classify(text, expected), finalLength: text.length, expectedLength: expected.length,
        httpRequests: s.httpRequests, modelCalls: s.modelCalls, serverCalls: s.calls,
      });
    });
  }
}
