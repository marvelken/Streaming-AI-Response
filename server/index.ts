import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamText, wrapLanguageModel, simulateReadableStream, type LanguageModelMiddleware } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import type { LanguageModelV4, LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { ticketById } from './tickets.ts';

const MODEL_MODE = process.env.MODEL_MODE === 'real' ? 'real' : 'mock';
const ERROR_AFTER = process.env.ERROR_AFTER ? Number(process.env.ERROR_AFTER) : undefined;
const SERVER_CACHE = process.env.SERVER_CACHE === '1';
const REAL_CALL_LIMIT = Number(process.env.REAL_CALL_LIMIT ?? 40);
const PORT = Number(process.env.PORT ?? 8791);
const MOCK_CHUNKS = 120;
const MOCK_CHUNK_DELAY_MS = 25;

// ---------- mock answer: fixed text split into exactly 120 chunks ----------
const MOCK_ANSWER_TEXT =
  'Summary: The customer reports a problem that started after a recent change on our side and is now blocking normal work for their team. ' +
  'They have already tried the obvious self-service steps, including the help articles and repeating the action several times, without success. ' +
  'The issue has a direct business cost: lost time, a missed internal deadline, or money that has to be reconciled by their finance team. ' +
  'They are a long-standing customer and the tone is frustrated but cooperative. ' +
  'Requested outcome: fix or reverse the problem, confirm the account state in writing, and explain the root cause so it does not happen again. ' +
  'Suggested priority: high. Suggested next step: acknowledge within one hour, verify the account details, and assign to the owning team today.';

function splitIntoChunks(text: string, n: number): string[] {
  const words = text.split(' ').map((w, i, a) => (i < a.length - 1 ? w + ' ' : w));
  if (words.length < n) throw new Error(`mock answer has ${words.length} words, need >= ${n}`);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const from = Math.floor((i * words.length) / n);
    const to = Math.floor(((i + 1) * words.length) / n);
    out.push(words.slice(from, to).join(''));
  }
  return out;
}
export const MOCK_CHUNK_TEXT = splitIntoChunks(MOCK_ANSWER_TEXT, MOCK_CHUNKS);
const mockAnswerFor = (ticketId: string) => MOCK_CHUNK_TEXT.join('');

function createMockModel(): LanguageModelV4 {
  return new MockLanguageModelV4({
    provider: 'mock',
    modelId: 'mock-summary-120x25ms',
    doStream: async () => ({
      stream: simulateReadableStream<LanguageModelV4StreamPart>({
        initialDelayInMs: 0,
        chunkDelayInMs: MOCK_CHUNK_DELAY_MS,
        chunks: [
          { type: 'stream-start', warnings: [] },
          { type: 'text-start', id: 'txt-0' },
          ...MOCK_CHUNK_TEXT.map((delta) => ({ type: 'text-delta' as const, id: 'txt-0', delta })),
          { type: 'text-end', id: 'txt-0' },
          {
            type: 'finish',
            finishReason: { unified: 'stop', raw: 'stop' },
            usage: {
              inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: MOCK_CHUNKS, text: MOCK_CHUNKS, reasoning: 0 },
            },
          },
        ],
      }),
    }),
  });
}

// ---------- counters ----------
type CallRecord = {
  n: number;
  ticketId: string;
  startedAt: number;
  endedAt?: number;
  outcome: 'running' | 'completed' | 'aborted' | 'errored';
  chunks: number;
  chunksAfterAbort: number;
  firstChunkMs?: number;
};
function freshStats() {
  return {
    mode: MODEL_MODE,
    errorAfter: ERROR_AFTER ?? null,
    serverCache: SERVER_CACHE,
    httpRequests: 0,
    httpRequestsAborted: 0,
    httpStreamsInFlight: 0,
    modelCalls: 0,
    modelCallsCompleted: 0,
    modelCallsAborted: 0,
    modelCallsErrored: 0,
    chunksSentBeforeAbort: 0,
    chunksAfterAbort: 0,
    cacheHits: 0,
    realCallsRefused: 0,
    requests: [] as { ticketId: string; at: number }[],
    calls: [] as CallRecord[],
    usage: [] as unknown[],
  };
}
let stats = freshStats();
const t0 = Date.now();
const now = () => Date.now() - t0;

// Real-call budget survives server restarts and stats resets.
const BUDGET_FILE = new URL('../results/real-call-budget.json', import.meta.url);
function readBudget(): { realModelCalls: number; refused: number } {
  if (!existsSync(BUDGET_FILE)) return { realModelCalls: 0, refused: 0 };
  return JSON.parse(readFileSync(BUDGET_FILE, 'utf8'));
}
function writeBudget(b: { realModelCalls: number; refused: number }) {
  mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
  writeFileSync(BUDGET_FILE, JSON.stringify(b, null, 2));
}

// Counts only real invocations of the underlying model (doStream).
function countingMiddleware(ticketId: string): LanguageModelMiddleware {
  return {
    specificationVersion: 'v4',
    wrapStream: async ({ doStream, params }) => {
      stats.modelCalls++;
      if (MODEL_MODE === 'real') {
        const b = readBudget();
        b.realModelCalls++;
        writeBudget(b);
      }
      const rec: CallRecord = { n: stats.modelCalls, ticketId, startedAt: now(), outcome: 'running', chunks: 0, chunksAfterAbort: 0 };
      stats.calls.push(rec);
      const { stream, ...rest } = await doStream();
      let aborted = false;
      const signal = params.abortSignal;
      const onAbort = () => {
        if (rec.outcome !== 'running' || aborted) return;
        aborted = true;
        rec.outcome = 'aborted';
        rec.endedAt = now();
        stats.modelCallsAborted++;
        stats.chunksSentBeforeAbort += rec.chunks;
      };
      if (signal?.aborted) onAbort();
      signal?.addEventListener('abort', onAbort, { once: true });
      const reader = stream.getReader();
      const markErrored = () => {
        if (rec.outcome !== 'running') return;
        rec.outcome = 'errored';
        rec.endedAt = now();
        stats.modelCallsErrored++;
      };
      return {
        ...rest,
        // A pull-based wrapper so stream errors (not only 'error' parts) are counted.
        stream: new ReadableStream<LanguageModelV4StreamPart>({
          async pull(controller) {
            let r: ReadableStreamReadResult<LanguageModelV4StreamPart>;
            try {
              r = await reader.read();
            } catch (e) {
              markErrored();
              controller.error(e);
              return;
            }
            if (r.done) {
              if (rec.outcome === 'running') {
                rec.outcome = 'completed';
                rec.endedAt = now();
                stats.modelCallsCompleted++;
              }
              controller.close();
              return;
            }
            const part = r.value;
            if (part.type === 'text-delta') {
              if (aborted) {
                rec.chunksAfterAbort++;
                stats.chunksAfterAbort++;
              } else {
                if (rec.chunks === 0) rec.firstChunkMs = now() - rec.startedAt;
                rec.chunks++;
              }
            }
            if (part.type === 'error') markErrored();
            controller.enqueue(part);
          },
          cancel(reason) {
            return reader.cancel(reason);
          },
        }),
      };
    },
  };
}

// ERROR_AFTER=N: the model stream throws after N text chunks.
function errorAfterMiddleware(n: number): LanguageModelMiddleware {
  return {
    specificationVersion: 'v4',
    wrapStream: async ({ doStream }) => {
      const { stream, ...rest } = await doStream();
      let seen = 0;
      return {
        ...rest,
        stream: stream.pipeThrough(
          new TransformStream<LanguageModelV4StreamPart, LanguageModelV4StreamPart>({
            transform(part, controller) {
              if (part.type === 'text-delta') {
                if (seen >= n) {
                  controller.error(new Error(`Injected model failure after ${n} chunks (ERROR_AFTER=${n})`));
                  return;
                }
                seen++;
              }
              controller.enqueue(part);
            },
          }),
        ),
      };
    },
  };
}

// SERVER_CACHE=1: cache middleware modelled on the AI SDK "Caching responses" docs.
const streamCache = new Map<string, LanguageModelV4StreamPart[]>();
const cacheMiddleware: LanguageModelMiddleware = {
  specificationVersion: 'v4',
  wrapStream: async ({ doStream, params, model }) => {
    const key = JSON.stringify({ modelId: model.modelId, prompt: params.prompt });
    const cached = streamCache.get(key);
    if (cached) {
      stats.cacheHits++;
      return {
        stream: simulateReadableStream({ initialDelayInMs: 0, chunkDelayInMs: 10, chunks: cached }),
      };
    }
    const { stream, ...rest } = await doStream();
    const parts: LanguageModelV4StreamPart[] = [];
    let failed = false;
    return {
      ...rest,
      stream: stream.pipeThrough(
        new TransformStream<LanguageModelV4StreamPart, LanguageModelV4StreamPart>({
          transform(part, controller) {
            if (part.type === 'error') failed = true;
            parts.push(part);
            controller.enqueue(part);
          },
          flush() {
            if (!failed) streamCache.set(key, parts);
          },
        }),
      ),
    };
  },
};

function baseModel(): LanguageModelV4 {
  if (MODEL_MODE === 'mock') return createMockModel();
  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_MODEL;
  if (!apiKey || !modelId) throw new Error('MODEL_MODE=real needs OPENROUTER_API_KEY and OPENROUTER_MODEL');
  const openrouter = createOpenRouter({ apiKey });
  return openrouter.chat(modelId, { usage: { include: true } }) as unknown as LanguageModelV4;
}
const sharedBaseModel = baseModel();

function modelFor(ticketId: string) {
  const middleware: LanguageModelMiddleware[] = [];
  if (SERVER_CACHE) middleware.push(cacheMiddleware); // outermost: a hit never reaches the counter
  middleware.push(countingMiddleware(ticketId));
  if (ERROR_AFTER !== undefined) middleware.push(errorAfterMiddleware(ERROR_AFTER));
  return wrapLanguageModel({ model: sharedBaseModel, middleware });
}

// ---------- HTTP ----------
const app = new Hono();
// The browser calls this server directly (not through the vite preview proxy, which hides broken streams).
app.use('/api/*', cors({ origin: '*' }));

app.post('/api/summary/:ticketId', async (c) => {
  const ticketId = c.req.param('ticketId');
  const ticket = ticketById(ticketId);
  if (!ticket) return c.text('unknown ticket', 404);
  stats.httpRequests++;
  stats.requests.push({ ticketId, at: now() });
  const signal = c.req.raw.signal;
  signal.addEventListener('abort', () => stats.httpRequestsAborted++, { once: true });

  if (MODEL_MODE === 'real' && !SERVER_CACHE && readBudget().realModelCalls >= REAL_CALL_LIMIT) {
    const b = readBudget();
    b.refused++;
    writeBudget(b);
    stats.realCallsRefused++;
    console.warn(`[budget] refused real call for ${ticketId}: REAL_CALL_LIMIT=${REAL_CALL_LIMIT} reached`);
    return c.text(`REAL_CALL_LIMIT (${REAL_CALL_LIMIT}) reached`, 429);
  }

  const result = streamText({
    model: modelFor(ticketId),
    system: 'You are a support lead. Summarise the ticket in plain text for an agent: the problem, the business impact, what the customer wants, and a suggested priority. No markdown.',
    prompt: `Ticket ${ticket.id} from ${ticket.customer}\nSubject: ${ticket.subject}\n\n${ticket.body}`,
    abortSignal: signal,
    maxRetries: 0,
    ...(MODEL_MODE === 'real' ? { maxOutputTokens: 300 } : {}),
    onFinish: ({ totalUsage, providerMetadata }) => {
      stats.usage.push({ ticketId, at: now(), totalUsage, providerMetadata });
    },
    onError: ({ error }) => {
      console.warn(`[stream error] ${ticketId}: ${(error as Error)?.message ?? String(error)}`);
    },
  });
  const response = result.toTextStreamResponse();
  // Track response bodies still streaming (cache replays never reach the model counter).
  const reader = response.body!.getReader();
  let open = true;
  const close = () => {
    if (open) { open = false; stats.httpStreamsInFlight--; }
  };
  stats.httpStreamsInFlight++;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const r = await reader.read();
        if (r.done) { close(); controller.close(); } else controller.enqueue(r.value);
      } catch (e) {
        close();
        controller.error(e);
      }
    },
    cancel(reason) {
      close();
      return reader.cancel(reason);
    },
  });
  return new Response(body, { status: response.status, headers: response.headers });
});

app.get('/api/stats', (c) => c.json({ ...stats, budget: readBudget(), realCallLimit: REAL_CALL_LIMIT }));
app.post('/api/stats/reset', (c) => {
  stats = freshStats();
  return c.json({ ok: true });
});
app.post('/api/cache/clear', (c) => {
  streamCache.clear();
  return c.json({ ok: true });
});
// Test helper: the exact text the mock model streams, so tests know when the panel is complete.
app.get('/api/expected/:ticketId', (c) => c.text(MODEL_MODE === 'mock' ? mockAnswerFor(c.req.param('ticketId')) : ''));
app.get('/api/health', (c) => c.json({ ok: true, mode: MODEL_MODE, errorAfter: ERROR_AFTER ?? null, serverCache: SERVER_CACHE }));

serve({ fetch: app.fetch, port: PORT }, () => {
  console.log(`server on :${PORT} mode=${MODEL_MODE} errorAfter=${ERROR_AFTER ?? '-'} serverCache=${SERVER_CACHE}`);
});
