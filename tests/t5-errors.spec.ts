import { test } from '@playwright/test';
import { combos, RUNS, resetServer, expectedText, openTicket, marks, stats, panelTexts, panelErrors, classify, save } from './helpers.ts';

const OBSERVE_MS = Number(process.env.OBSERVE_MS ?? 25_000);

for (const c of combos()) {
  for (let run = 1; run <= RUNS; run++) {
    test(`t5 errors ${c.lib} ${c.config} run ${run}`, async ({ page }) => {
      await resetServer();
      const expected = await expectedText();
      const consoleErrors: string[] = [];
      page.on('console', (msg) => msg.type() === 'error' && consoleErrors.push(msg.text()));
      await page.goto(c.url());
      await openTicket(page);
      // Sample the panel every 100 ms for the whole window.
      const samples: { t: number; state: string; len: number; error: string | null }[] = [];
      const start = Date.now();
      while (Date.now() - start < OBSERVE_MS) {
        const [text] = await panelTexts(page);
        const [err] = await panelErrors(page);
        samples.push({ t: Date.now() - start, state: classify(text ?? '', expected), len: (text ?? '').length, error: err });
        await page.waitForTimeout(100);
      }
      const s = await stats();
      const m = await marks(page);
      const last = samples[samples.length - 1];
      const shown = last.error && last.len > 0 ? 'error + partial text' : last.error ? 'error only' : last.len > 0 ? 'partial text only' : 'blank';
      // Condense samples into state changes.
      const changes = samples.filter((x, i) => i === 0 || x.state !== samples[i - 1].state || x.error !== samples[i - 1].error || x.len !== samples[i - 1].len);
      save(process.env.SUITE ?? 't5-errors', `${c.lib}-${c.config}-run${run}`, {
        lib: c.lib, config: c.config, run, observeMs: OBSERVE_MS, errorAfter: Number(process.env.ERROR_AFTER),
        finalShows: shown, finalLength: last.len, finalError: last.error,
        everShowedError: samples.some((x) => x.error), everShowedPartial: samples.some((x) => x.state === 'partial'),
        modelCalls: s.modelCalls, retriesByClient: s.modelCalls - 1, httpRequests: s.httpRequests,
        modelCallsErrored: s.modelCallsErrored,
        callStartTimesMs: s.calls.map((x) => x.startedAt - s.calls[0].startedAt),
        stateChanges: changes, appErrors: m.errors, consoleErrors,
      });
    });
  }
}
