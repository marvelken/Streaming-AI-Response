import { expect, type Page } from '@playwright/test';
import type {} from '../web/src/shared/instrument.ts'; // window.__* typings
import { mkdirSync, writeFileSync } from 'node:fs';

export const API = `http://localhost:${process.env.PORT ?? 8791}`;
export const TICKET = 'T-1001';
export const RUNS = Number(process.env.RUNS ?? 5);
export const REAL = process.env.MODEL_MODE === 'real';

export type Combo = { lib: string; config: string; url: (extra?: string) => string };
const ALL: Combo[] = [
  { lib: 'rq', config: 'default', url: (x = '') => `/rq.html?config=default${x}` },
  { lib: 'rq', config: 'cached', url: (x = '') => `/rq.html?config=cached${x}` },
  { lib: 'swr', config: 'default', url: (x = '') => `/swr.html?config=default${x}` },
  { lib: 'swr', config: 'cached', url: (x = '') => `/swr.html?config=cached${x}` },
  { lib: 'swr-workaround', config: 'default', url: (x = '') => `/swr.html?variant=workaround${x}` },
  { lib: 'rtk', config: 'default', url: (x = '') => `/rtk.html?config=default${x}` },
  { lib: 'rtk', config: 'cached', url: (x = '') => `/rtk.html?config=cached${x}` },
];
export function combos(): Combo[] {
  const libs = process.env.LIBS?.split(',');
  const configs = process.env.CONFIGS?.split(',');
  return ALL.filter((c) => (!libs || libs.includes(c.lib)) && (!configs || configs.includes(c.config)));
}

export type Stats = {
  httpRequests: number; httpRequestsAborted: number; httpStreamsInFlight: number; modelCalls: number; modelCallsCompleted: number;
  modelCallsAborted: number; modelCallsErrored: number; chunksSentBeforeAbort: number; chunksAfterAbort: number;
  cacheHits: number; realCallsRefused: number;
  calls: { n: number; outcome: string; chunks: number; chunksAfterAbort: number; startedAt: number; endedAt?: number; firstChunkMs?: number }[];
  requests: { ticketId: string; at: number }[];
  usage: unknown[];
};
export const stats = async (): Promise<Stats> => (await fetch(`${API}/api/stats`)).json();
export async function resetServer() {
  await fetch(`${API}/api/stats/reset`, { method: 'POST' });
  await fetch(`${API}/api/cache/clear`, { method: 'POST' });
}
export const expectedText = async () => (REAL ? '' : (await fetch(`${API}/api/expected/${TICKET}`)).text());

export const panelTexts = (page: Page) =>
  page.$$eval('[data-testid="summary-panel"]', (els) => els.map((e) => e.querySelector('[data-testid="summary-text"]')?.textContent ?? ''));
export const panelErrors = (page: Page) =>
  page.$$eval('[data-testid="summary-panel"]', (els) => els.map((e) => e.querySelector('[data-testid="summary-error"]')?.textContent ?? null));

export async function marks(page: Page) {
  return page.evaluate(() => ({
    openedAt: window.__openedAt ?? null,
    firstChunkAt: window.__firstChunkAt ?? null,
    doneAt: window.__doneAt ?? null,
    renders: window.__renders,
    textLog: window.__textLog,
    errors: window.__errors,
  }));
}

/**
 * Waits until every panel shows `expected` (mock mode), or, when that does not happen,
 * until no model call is running on the server and the panel text has not changed for `quietMs`.
 */
export async function waitSettled(page: Page, expected: string, { timeoutMs = 20_000, quietMs = 1000 } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const texts = await panelTexts(page);
    const s = await stats();
    const running = s.calls.some((c) => c.outcome === 'running') || s.httpStreamsInFlight > 0;
    // "Finished" means the panel shows the full answer AND the server has no model call still streaming.
    if (expected && !running && texts.length > 0 && texts.every((t) => t === expected)) return { reason: 'full-text', waitedMs: Date.now() - start };
    const sinceChange = await page.evaluate(() => {
      const log = window.__textLog;
      return log.length ? performance.now() - log[log.length - 1].t : performance.now() - (window.__openedAt ?? 0);
    });
    if (!running && sinceChange > quietMs) return { reason: 'quiet', waitedMs: Date.now() - start };
    await page.waitForTimeout(50);
  }
  return { reason: 'timeout', waitedMs: Date.now() - start };
}

export async function openTicket(page: Page) {
  await page.getByTestId(`open-${TICKET}`).click();
  await expect(page.getByTestId('ticket-detail')).toBeVisible();
}
export async function back(page: Page) {
  await page.getByTestId('back').click();
  await expect(page.getByTestId('ticket-list')).toBeVisible();
}

export function classify(text: string, expected: string) {
  if (!text) return 'empty';
  if (expected && text === expected) return 'full';
  if (expected && text.length > expected.length) return 'longer-than-full';
  if (expected && expected.startsWith(text)) return 'partial';
  if (!expected) return 'non-empty';
  return 'other';
}

export function save(suite: string, name: string, data: unknown) {
  const dir = `results/raw/${suite}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ suite, name, savedAt: new Date().toISOString(), ...(data as object) }, null, 2));
}

export const summaryCommits = (renders: { id: string }[]) => renders.filter((r) => r.id.startsWith('summary-')).length;
