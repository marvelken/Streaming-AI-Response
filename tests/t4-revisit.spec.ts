import { test } from '@playwright/test';
import { combos, RUNS, resetServer, expectedText, openTicket, back, waitSettled, marks, stats, panelTexts, classify, save } from './helpers.ts';

const WAIT_MS = Number(process.env.REVISIT_WAIT_MS ?? 5000);
const SUITE = process.env.SUITE ?? `t4-revisit-${WAIT_MS / 1000}s`;

for (const c of combos()) {
  for (let run = 1; run <= RUNS; run++) {
    test(`${SUITE} ${c.lib} ${c.config} run ${run}`, async ({ page }) => {
      test.setTimeout(WAIT_MS + 120_000);
      await resetServer();
      const expected = await expectedText();
      await page.goto(c.url());
      await openTicket(page);
      const firstSettled = await waitSettled(page, expected);
      const [firstText] = await panelTexts(page);
      const firstMarks = await marks(page);
      const before = await stats();
      await back(page);
      await page.waitForTimeout(WAIT_MS);
      const beforeReopen = await stats();

      await openTicket(page);
      const firstCommit = await page.evaluate(() => window.__textLog[0] ?? null);
      // In real mode there is no fixed expected text: the first visit's answer is the reference.
      const reference = expected || firstText;
      const settled = await waitSettled(page, expected);
      await page.waitForTimeout(300);
      const m = await marks(page);
      const after = await stats();
      const [finalText] = await panelTexts(page);
      save(SUITE, `${c.lib}-${c.config}-run${run}`, {
        lib: c.lib, config: c.config, run, waitMs: WAIT_MS, mode: process.env.MODEL_MODE ?? 'mock', serverCache: process.env.SERVER_CACHE === '1',
        firstVisit: {
          settled: firstSettled, state: classify(firstText, expected), length: firstText.length,
          timeToFullTextMs: firstMarks.doneAt !== null ? firstMarks.doneAt - firstMarks.openedAt! : null,
          httpRequests: before.httpRequests, modelCalls: before.modelCalls,
        },
        modelCallsDuringWait: beforeReopen.modelCalls - before.modelCalls,
        revisit: {
          firstCommitLength: firstCommit?.len ?? null,
          stateAtFirstCommit: firstCommit ? (firstCommit.len === 0 ? 'empty' : firstCommit.len === reference.length ? 'full' : 'other') : null,
          settled, finalState: classify(finalText, expected), finalLength: finalText.length, referenceLength: reference.length,
          finalEqualsFirstVisit: finalText === firstText,
          timeToFullTextMs: m.doneAt !== null ? m.doneAt - m.openedAt! : null,
          timeToFirstChunkMs: m.firstChunkAt !== null ? m.firstChunkAt - m.openedAt! : null,
          textLengthSequence: m.textLog.filter((x) => x.panel === 0).map((x) => x.len),
          wentBackToEmpty: m.textLog.some((x, i) => i > 0 && x.len === 0 && m.textLog[0].len > 0),
        },
        extraModelCalls: after.modelCalls - beforeReopen.modelCalls,
        extraHttpRequests: after.httpRequests - beforeReopen.httpRequests,
        totals: { httpRequests: after.httpRequests, modelCalls: after.modelCalls, cacheHits: after.cacheHits },
        serverCalls: after.calls, usage: after.usage,
      });
    });
  }
}
