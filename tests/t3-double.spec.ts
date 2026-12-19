import { test } from '@playwright/test';
import { combos, RUNS, resetServer, expectedText, openTicket, waitSettled, stats, panelTexts, classify, save, marks, summaryCommits } from './helpers.ts';

for (const c of combos()) {
  for (let run = 1; run <= RUNS; run++) {
    test(`t3 double ${c.lib} ${c.config} run ${run}`, async ({ page }) => {
      await resetServer();
      const expected = await expectedText();
      await page.goto(c.url('&double=1'));
      await openTicket(page);
      const settled = await waitSettled(page, expected);
      await page.waitForTimeout(300);
      const s = await stats();
      const texts = await panelTexts(page);
      const m = await marks(page);
      save(process.env.SUITE ?? 't3-double', `${c.lib}-${c.config}-run${run}`, {
        lib: c.lib, config: c.config, run, settled, mode: process.env.MODEL_MODE ?? 'mock',
        panels: texts.length,
        bothPanelsSameText: texts.length === 2 && texts[0] === texts[1],
        panelStates: texts.map((t) => classify(t, expected)),
        panelLengths: texts.map((t) => t.length),
        profilerCommits: summaryCommits(m.renders),
        httpRequests: s.httpRequests, modelCalls: s.modelCalls, serverCalls: s.calls, usage: s.usage,
        ...(process.env.MODEL_MODE === 'real' ? { textLog: m.textLog, openedAt: m.openedAt } : {}),
      });
    });
  }
}
