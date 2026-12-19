import { test } from '@playwright/test';
import { combos, RUNS, resetServer, expectedText, openTicket, back, waitSettled, marks, stats, panelTexts, classify, save } from './helpers.ts';

for (const c of combos()) {
  for (let run = 1; run <= RUNS; run++) {
    test(`t2 cancel ${c.lib} ${c.config} run ${run}`, async ({ page }) => {
      await resetServer();
      const expected = await expectedText();
      await page.goto(c.url());
      await openTicket(page);
      await page.waitForFunction(() => window.__firstChunkAt !== undefined, null, { timeout: 15_000 });
      await page.waitForTimeout(500);
      const [textAtBack] = await panelTexts(page);
      await back(page);
      await page.waitForTimeout(3000);
      const afterWait = await stats();
      const call = afterWait.calls[0];

      await openTicket(page);
      const firstCommit = await page.evaluate(() => window.__textLog[0] ?? null);
      const [textRightAfterReopen] = await panelTexts(page);
      const settled = await waitSettled(page, expected);
      const m = await marks(page);
      const after = await stats();
      const [finalText] = await panelTexts(page);
      save(process.env.SUITE ?? 't2-cancel', `${c.lib}-${c.config}-run${run}`, {
        lib: c.lib, config: c.config, run,
        textLengthAtBack: textAtBack.length,
        serverSawAbort: afterWait.modelCallsAborted > 0,
        modelCallsAborted: afterWait.modelCallsAborted,
        chunksSentBeforeAbort: afterWait.chunksSentBeforeAbort,
        firstCallOutcomeAfter3s: call?.outcome ?? null,
        firstCallChunks: call?.chunks ?? null,
        streamKeptRunningInBackground: call ? call.outcome !== 'aborted' : null,
        modelCallsBeforeReopen: afterWait.modelCalls,
        reopen: {
          stateRightAfterClick: classify(textRightAfterReopen, expected),
          firstCommitLength: firstCommit?.len ?? null,
          stateAtFirstCommit: firstCommit ? (firstCommit.len === 0 ? 'empty' : firstCommit.len === expected.length ? 'full' : 'partial-or-other') : null,
          settled,
          finalState: classify(finalText, expected), finalLength: finalText.length, expectedLength: expected.length,
          timeToFullTextMs: m.doneAt !== null ? m.doneAt - m.openedAt! : null,
          textLengthSequence: m.textLog.filter((x) => x.panel === 0).map((x) => x.len),
          wentBackToEmpty: m.textLog.some((x, i) => i > 0 && x.len === 0 && m.textLog[0].len > 0),
        },
        extraModelCallsAfterReopen: after.modelCalls - afterWait.modelCalls,
        extraHttpRequestsAfterReopen: after.httpRequests - afterWait.httpRequests,
        totals: { httpRequests: after.httpRequests, modelCalls: after.modelCalls }, serverCalls: after.calls,
      });
    });
  }
}
