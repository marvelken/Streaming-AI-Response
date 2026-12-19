# Streaming AI responses in React: React Query vs SWR vs RTK Query (test log)

This log is written while the project is built. Commands are logged with their exit code. Numbers in the tables come only from `results/*.json` via `scripts/report.mjs`.

## Environment

- `node scripts/env.mjs` (cwd: `.`) exit 0

## Setup log

- Created `article.md` and `scripts/log.mjs` (a wrapper that runs a command and appends it with its exit code to a section of this file).
- `git init` (cwd: `.`) exit 0
- `npm view @tanstack/react-query dist-tags` (cwd: `.`) exit 0
- `npm view @tanstack/react-query versions --json | grep -c '"6\.' ; true` (cwd: `.`) exit 0
- `npm view @tanstack/react-query dist-tags` output: `{ alpha: 5.0.0-alpha.91, beta: 5.0.0-beta.35, rc: 5.0.0-rc.16, previous: 4.44.0, latest: 5.108.9 }`. No v6 alpha, beta, or next tag exists, and `npm view @tanstack/react-query versions` lists zero 6.x versions. The v6 extra test is skipped.
- `npm install ai @openrouter/ai-sdk-provider hono @hono/node-server @tanstack/react-query swr @reduxjs/toolkit react-redux react react-dom zod` (cwd: `.`) exit 0
- The first `npm install -D ...` run hit the 120 s tool timeout and was moved to the background while still running. An `npm ls` taken during that time showed the dev packages as `extraneous` because `package.json` was not written yet. I ran the same dev install again in the foreground. The background copy then also finished with exit 0, which is why the dev install appears twice below.
- `npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom @types/node tsx @playwright/test` (cwd: `.`) exit 0
- `npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom @types/node tsx @playwright/test` (cwd: `.`) exit 0
- `npm ls --depth=0 > results/npm-ls.txt` (cwd: `.`) exit 0
- `npx playwright install chromium` (cwd: `.`) exit 0
- `npm ls --depth=0 > results/npm-ls.txt` (cwd: `.`) exit 0
- `npm install @ai-sdk/provider@4.0.43` (cwd: `.`) exit 0
- `npx tsc -p server/tsconfig.json` (cwd: `.`) exit 0
- FAILURE: first server start failed with `Error: listen EADDRINUSE: address already in use :::8787`. Another unrelated project on this machine (`Data-table-comaprison/ask-your-table`) was already listening on 8787. Fix: the server default port is now 8791 (override with `PORT`). I did not stop the other process.
- AI SDK installed version is `ai@7.1.15` (latest stable, not v5 as many docs assume). The mock model export is `MockLanguageModelV4` from `ai/test` (the package also exports `MockLanguageModelV3`; there is no `MockLanguageModelV2` in this version). `simulateReadableStream` is exported from both `ai` and `ai/test`. Middleware objects must declare `specificationVersion: 'v4'`. Stream parts are `text-start` / `text-delta` (field `delta`) / `text-end` / `finish` with `finishReason: { unified, raw }` and nested `usage.inputTokens.total` etc.
- `@openrouter/ai-sdk-provider@3.1.0` declares `peerDependencies: { ai: ^7.0.0 }` and implements `specificationVersion = "v4"`, so it works with `ai@7`.
- `streamText` in `ai@7` has `maxRetries` (default 2, retries errors that happen before any output) and a new `streamRetries` (default 0). The server sets `maxRetries: 0` so that `modelCalls` only ever counts calls the client caused, never server-side retries.
- FAILURE (my bug, server counters): with `ERROR_AFTER=40` the first version counted the failed call as `modelCallsAborted: 1, modelCallsErrored: 0`. Cause: the injected failure is a stream error (`controller.error`), which never passes through a `TransformStream` `transform()` as an `error` part, and Hono then closed the request, which fired the abort signal. Fix: the counting middleware now wraps the inner reader in a pull-based `ReadableStream` and marks the call `errored` when `reader.read()` throws. After the fix: `modelCallsErrored: 1, modelCallsAborted: 0, chunks: 40`.
- Server smoke test (curl, not a measurement): a full stream returns 200; a curl that disconnects early makes the server record `modelCallsAborted: 1` with `chunksAfterAbort: 0`, so the request signal reaches the model call. With `ERROR_AFTER=40` the HTTP response is 200 but the body is cut off (curl exit 18, "transfer closed with outstanding read data remaining"), so a browser `fetch` reader will see a network error, not a clean end. With `SERVER_CACHE=1` the second identical request is served by the cache middleware and does not increase `modelCalls`.
- `npm run build` (cwd: `.`) exit 0
- `npm run build` (cwd: `.`) exit 0
- `npm run build` (cwd: `.`) exit 0
- Final step: `git add -A` and a local commit (no remote created or pushed). `.env` with the OpenRouter key is git-ignored. My first key check (`git grep -n "sk-or-v1" --cached`) failed with `fatal: option '--cached' must come before non-option arguments`, so it checked nothing. The corrected check, `git grep -n "sk-or-v1" HEAD`, matches only this log line (the key prefix), not a key, and `.env` is not tracked.

## Build 1 (React Query)

- `npx tsc -p tsconfig.json` (cwd: `web`) exit 2

  FAILURE output (last 40 lines):

```
src/swr/useSummaryCached.ts(31,55): error TS2345: Argument of type '["summary", string] | null' is not assignable to parameter of type 'Key'.
  Type 'null' is not assignable to type 'readonly ["summary", string]'.
```
- Installed `@tanstack/react-query@5.108.9` exports the helper as `experimental_streamedQuery` (in `query-core/build/modern/index.d.ts`: `streamedQuery as experimental_streamedQuery`). Plain `streamedQuery` is not exported from the package root in v5.
- The installed version uses `streamFn` (not `queryFn`) for the stream source. `streamedQuery(...)` itself returns the function you pass as `queryFn`. Other options in this version: `refetchMode` (`reset` default, `append`, `replace`), `reducer`, `initialValue`. The type requires `reducer` and `initialValue` together.
- The `.d.ts` doc comment states: "If `streamFn` does not read `signal`, the stream continues after the last observer unsubscribes." Our `streamFn` passes `signal` to `fetch`.
- Two variants written in `web/src/rq/useSummary.ts`: `useSummaryChunks` (default, `data` is `string[]`, joined at render with `data.join('')`, opened with `?variant=chunks`) and `useSummary` (reducer `text + chunk`, `initialValue: ''`). The reducer variant is the one used in every test.
- Configs (`web/src/rq/main.tsx`): `default` = `new QueryClient({})`; `cached` = `staleTime: Infinity, gcTime: 3600000`.
- Retry default from installed source `query-core/build/modern/retryer.js` line 129: `const retry = config.retry ?? (isServer() ? 0 : 3);` so 3 retries in the browser, and `retryDelay` doubles from 1 s up to 30 s.

- What the tests showed (numbers in Results tables). Unmount during a stream cancels the fetch: the server saw the abort in 5/5 runs, because the query's `signal` is passed to `fetch`. With the `default` config, a reopen or revisit first shows the old text, then `refetchMode: 'reset'` puts the query back to empty and streams again (one extra model call). With the `cached` config, a finished answer is reused with 0 extra calls. A cancelled one stays partial forever (see Surprises).
- In the installed source (`query-core/build/modern/streamedQuery.js`), each chunk is written with `context.client.setQueryData(...)`, so the cache holds `success` data from the first chunk on. A refetch only resets when `query.isFetched()` is true and `refetchMode === 'reset'`.
- Errors: the query retries 3 times (calls started at 0, 2164, 5312, 10461 ms in run 1), and each retry restarts the text from the beginning. No error is shown while it retries. After the last failure the panel shows the error and the partial text.

## Build 2 (SWR)

- Installed `swr@2.5.1`. `useSWRSubscription` (from `swr/subscription`) is still marked `@experimental` in its type docs. The subscribe function gets `(key, { next })`; `next(err, data)` accepts a `MutatorCallback`, so `next(null, prev => (prev ?? '') + chunk)` type-checks.
- Reading the installed source (`swr/dist/subscription/index.mjs`): the hook keeps a ref count per key and calls `subscribe` in a layout effect whenever the ref count goes from 0 to 1. It never looks at `dedupingInterval`, `revalidateOnMount`, `revalidateIfStale` or any staleness setting before calling `subscribe`. When the last subscriber unmounts it calls the dispose function but does not clear the cached data. The data is stored with `swr.mutate(data, false)` under the key `$sub$` + serialized key.
- `cached` config uses documented SWR options only: `{ revalidateOnMount: false, revalidateIfStale: false, revalidateOnFocus: false, dedupingInterval: 3600000 }`. From the source above I expect them to have no effect on resubscribing; the tests measure it.
- SWR has no documented option to keep a finished subscription answer and skip resubscribing. A workaround is built as a third, clearly labelled variant (`web/src/swr/useSummaryCached.ts`, opened with `?variant=workaround`): when the stream finishes it writes the full text to a second SWR key `[\"summary-final\", id]` with `mutate(..., { revalidate: false })`, reads that key with `useSWR(key, null)`, and passes `null` as the subscription key once a final answer exists. It also resets the text with `next(null, '')` at the start of each subscription.
- FAILURE: `npx tsc -p web/tsconfig.json` (cwd `.`) exit 2:
  `src/swr/useSummaryCached.ts(31,55): error TS2345: Argument of type '[\"summary\", string] | null' is not assignable to parameter of type 'Key'. Type 'null' is not assignable to type 'readonly [\"summary\", string]'.`
  Fix: changed the explicit generic from `useSWRSubscription<string, Error, Key>` to `useSWRSubscription<string, Error, Key | null>` for the conditional key. After that `tsc` passed.
- `npx tsc -p web/tsconfig.json` (cwd: `.`) exit 0

- What the tests showed. The subscription cleanup aborts the fetch on unmount (5/5 server aborts). On every remount the subscription starts again, whatever the config. The documented options in the `cached` config made no measurable difference in any test.
- `next(null, prev => (prev ?? '') + chunk)` appends to whatever is in the cache. On a revisit, `prev` is the previous full answer, so the new stream is appended to it: the panel ends with 1540 chars (770 x 2). After a cancel, the new stream is appended to the partial text (884 to 889 chars). This is the exact code the prompt specifies, and I did not change it.
- Workaround variant: 37 extra lines (`results/loc.json`). It skips the model on revisit (0 extra calls at 5 s and 70 s) and avoids the doubled text. Limit: it records the answer only when the HTTP stream ends. In the first test run, leaving in the roughly 50 ms between the last visible chunk and the end of the stream made it resubscribe (logged under Test runs). After a cancel it always streams again (1 extra call), because nothing finished.
- Errors: the subscription sets `error` and keeps the partial `data`, so the panel shows both. There is no retry: SWR's error retry applies to fetcher revalidation, and a subscription has no fetcher (`useSWRNext(subscriptionKey, null, config)` in the installed source).

## Build 3 (RTK Query)

- Installed `@reduxjs/toolkit@2.16.0`, `react-redux@9.3.1`. Default `keepUnusedDataFor` in the installed source (`rtk-query.modern.mjs` line 1851) is `60` seconds.
- Workaround used, because RTK Query has no streaming query type: `getSummary` is a `build.query<string, string>` with `baseQuery: fakeBaseQuery()` and `queryFn: () => ({ data: '' })`. The real work is in `onCacheEntryAdded`: it awaits `cacheDataLoaded`, starts the fetch in a detached async function, appends each chunk with `updateCachedData((text) => text + chunk)`, then awaits `cacheEntryRemoved` and calls `controller.abort()`. Because `queryFn` has already resolved, a stream failure cannot become the query `error`; the code only `console.error`s it. Showing an error in the UI would need extra state outside the query result.
- Type errors: none. EXPECTED type errors in this workaround, GOT a clean `tsc` (TypeScript 7.1.2). In particular, returning a new string from the `updateCachedData` recipe (an Immer recipe on a primitive) type-checks, because `Recipe<string>` allows returning the next value.
- `cached` config spreads `keepUnusedDataFor: 3600` into `createApi`; `default` leaves it unset (60 s).

- What the tests showed. Unmounting does not cancel the stream: the server saw 0 aborts in 5/5 runs and the model call completed in the background. This is because `cacheEntryRemoved` only resolves when the cache entry is removed, `keepUnusedDataFor` (60 s) after the last subscriber leaves. On reopen within that window, the full answer is already there with 0 extra calls. After 70 s with the default config, the entry is gone, the panel starts empty and the model is called again.
- Errors: a stream failure only reaches the `console.error` in `onCacheEntryAdded`. The panel shows the partial text with no error state in 5/5 runs, and there is no retry (1 model call).

## Test runs

- Started `vite preview --config web/vite.config.ts --port 4173 --strictPort` (production build) for suite `smoke-t1`.
- `RUNS=1 npx playwright test tests/t1-smoothness.spec.ts` (suite `smoke-t1`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 0, consolidated into `results/smoke-t1.json`. Server log: `results/raw/smoke-t1.server.log`.
- FAILURE (my harness bug): the first smoke run of `scripts/run-suite.mjs smoke-t1` passed 7/7 tests but consolidated 0 runs, because the spec saved into a hard-coded `results/raw/t1-smoothness/` folder instead of the suite folder. Fix: every spec now saves into `results/raw/$SUITE/`. The smoke files are not used in any table.
- `RUNS=1 npx playwright test tests/t1-smoothness.spec.ts` (suite `smoke-t1`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/smoke-t1.json`. Server log: `results/raw/smoke-t1.server.log`.
- FAILURE: the smoke run recorded `profilerCommits: 0` for every library although the text changed 121 times. Cause: React removes `<Profiler onRender>` callbacks from production builds. Fix: the test build aliases `react-dom/client` to `react-dom/profiling` in `web/vite.config.ts`, which is React's documented way to profile a production build. Bundle-size numbers use a separate build with `NO_PROFILING=1`, so they are the normal production bundle.
- `RUNS=1 npx playwright test tests/t1-smoothness.spec.ts` (suite `smoke-t1`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/smoke-t1.json`. Server log: `results/raw/smoke-t1.server.log`.
- `RUNS=1 npx playwright test tests/t2-cancel.spec.ts` (suite `smoke-t2`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/smoke-t2.json`. Server log: `results/raw/smoke-t2.server.log`.
- `RUNS=1 npx playwright test tests/t3-double.spec.ts` (suite `smoke-t3`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/smoke-t3.json`. Server log: `results/raw/smoke-t3.server.log`.
- `RUNS=1 REVISIT_WAIT_MS=5000 npx playwright test tests/t4-revisit.spec.ts` (suite `smoke-t4`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/smoke-t4.json`. Server log: `results/raw/smoke-t4.server.log`.
- `RUNS=1 ERROR_AFTER=40 npx playwright test tests/t5-errors.spec.ts` (suite `smoke-t5`, server health {"ok":true,"mode":"mock","errorAfter":40,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/smoke-t5.json`. Server log: `results/raw/smoke-t5.server.log`.
- `RUNS=1 REVISIT_WAIT_MS=5000 SERVER_CACHE=1 CONFIGS=default npx playwright test tests/t4-revisit.spec.ts` (suite `smoke-t6`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":true}) exit 0. Raw runs saved: 4, consolidated into `results/smoke-t6.json`. Server log: `results/raw/smoke-t6.server.log`.
- FAILURE (harness, found in smoke test 5): with `ERROR_AFTER=40` every library showed "partial text only" and no error. Direct curl to the server fails as expected (`curl` exit 18), but the same request through the `vite preview` `/api` proxy hung and never finished: the proxy does not pass the broken upstream stream on to the browser, so the browser saw neither an end nor an error. Smoke tests 1 to 6 so far all went through that proxy. Fix: the browser now calls the API server directly (`http://localhost:8791`, override with `VITE_API` at build time), and the server enables CORS with `hono/cors`. All smoke results from before this fix are discarded, and every reported suite runs after it.
- `RUNS=1 ERROR_AFTER=40 LIBS=rq,swr,rtk CONFIGS=default npx playwright test tests/t5-errors.spec.ts` (suite `smoke-t5`, server health {"ok":true,"mode":"mock","errorAfter":40,"serverCache":false}) exit 0. Raw runs saved: 3, consolidated into `results/smoke-t5.json`. Server log: `results/raw/smoke-t5.server.log`.
- Smoke results (1 run each) were deleted; the tables use only the full suites from `scripts/run-all.sh` (5 runs per library per config, mock mode, production build, headless Chromium 161.0.8219.4).
- `npx playwright test tests/t1-smoothness.spec.ts` (suite `t1-smoothness`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 35, consolidated into `results/t1-smoothness.json`. Server log: `results/raw/t1-smoothness.server.log`.
- `npx playwright test tests/t2-cancel.spec.ts` (suite `t2-cancel`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 35, consolidated into `results/t2-cancel.json`. Server log: `results/raw/t2-cancel.server.log`.
- `npx playwright test tests/t3-double.spec.ts` (suite `t3-double`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 35, consolidated into `results/t3-double.json`. Server log: `results/raw/t3-double.server.log`.
- `REVISIT_WAIT_MS=5000 npx playwright test tests/t4-revisit.spec.ts` (suite `t4-revisit-5s`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 1. Raw runs saved: 33, consolidated into `results/t4-revisit-5s.json`. Server log: `results/raw/t4-revisit-5s.server.log`.
- `ERROR_AFTER=40 npx playwright test tests/t5-errors.spec.ts` (suite `t5-errors`, server health {"ok":true,"mode":"mock","errorAfter":40,"serverCache":false}) exit 0. Raw runs saved: 35, consolidated into `results/t5-errors.json`. Server log: `results/raw/t5-errors.server.log`.
- `REVISIT_WAIT_MS=5000 SERVER_CACHE=1 CONFIGS=default npx playwright test tests/t4-revisit.spec.ts` (suite `t6-server-cache`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":true}) exit 0. Raw runs saved: 20, consolidated into `results/t6-server-cache.json`. Server log: `results/raw/t6-server-cache.server.log`.
- `REVISIT_WAIT_MS=70000 npx playwright test tests/t4-revisit.spec.ts` (suite `t4-revisit-70s`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 35, consolidated into `results/t4-revisit-70s.json`. Server log: `results/raw/t4-revisit-70s.server.log`.
- `./scripts/run-all.sh` (cwd: `.`) exit 0
- FAILURE in `t4-revisit-5s` (Playwright exit 1, 33 of 35 passed). Exact errors from `results/raw/run-all.out`:
  1) `t4-revisit-5s rq cached run 3` (4.2m): `Test timeout of 125000ms exceeded. Error: page.evaluate: Test timeout of 125000ms exceeded. at helpers.ts:47` (inside `marks()` after the first visit).
  2) `t4-revisit-5s swr-workaround default run 5` (2.6m): `Test timeout of 125000ms exceeded. Error: page.waitForTimeout: Test timeout of 125000ms exceeded. at helpers.ts:73` (inside `waitSettled()` on the first visit).
  Both stalls happened during the first visit, before the revisit step, and a 50 ms `waitForTimeout` and a trivial `page.evaluate` each took minutes, so the browser page stopped responding. The same combos passed in their other 4 runs. I read this as a harness or machine stall (for example the laptop throttling or sleeping), not library behaviour, but I cannot prove it. Fix: added `KEEP_RAW=1` and `GREP` to `scripts/run-suite.mjs` and reran only those two runs. The earlier exit code is kept in `results/t4-revisit-5s.json` under `earlierInvocations`.
- `REVISIT_WAIT_MS=5000 KEEP_RAW=1 GREP=(rq cached run 3|swr-workaround default run 5)$ npx playwright test tests/t4-revisit.spec.ts --grep "(rq cached run 3|swr-workaround default run 5)$"` (suite `t4-revisit-5s`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 35, consolidated into `results/t4-revisit-5s.json`. Server log: `results/raw/t4-revisit-5s.server.log`.
- `node scripts/bundle.mjs` (cwd: `.`) exit 1

  FAILURE output (last 40 lines):

```
vite v8.4.4 building client environment for production...
transforming...
✓ 99 modules transformed.
rendering chunks...
computing gzip size...
web/web/dist-bundle/rq.html                              0.40 kB │ gzip:  0.27 kB
web/web/dist-bundle/rtk.html                             0.41 kB │ gzip:  0.27 kB
web/web/dist-bundle/swr.html                             0.41 kB │ gzip:  0.27 kB
web/web/dist-bundle/baseline.html                        0.42 kB │ gzip:  0.27 kB
web/web/dist-bundle/.vite/manifest.json                  0.86 kB │ gzip:  0.24 kB
web/web/dist-bundle/assets/baseline-BA13Sa8b.js          0.51 kB │ gzip:  0.35 kB
web/web/dist-bundle/assets/swr-Bn0ALM4a.js              14.28 kB │ gzip:  6.26 kB
web/web/dist-bundle/assets/rq-Bh8RWXvt.js               34.63 kB │ gzip: 10.42 kB
web/web/dist-bundle/assets/rtk-C_mGieHP.js              86.81 kB │ gzip: 28.72 kB
web/web/dist-bundle/assets/readTextStream-BrOecXl3.js  226.68 kB │ gzip: 71.90 kB

✓ built in 62ms
node:fs:442
    return binding.readFileUtf8(path, stringToFlags(options.flag));
                   ^

Error: ENOENT: no such file or directory, open 'web/dist-bundle/.vite/manifest.json'
    at readFileSync (node:fs:442:20)
    at file:///Users/marvelken-anele/Documents/streaming-ai-res/stream-once/scripts/bundle.mjs:11:29
    at ModuleJob.run (node:internal/modules/esm/module_job:271:25)
    at async onImport.tracePromise.__proto__ (node:internal/modules/esm/loader:578:26)
    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:116:5) {
  errno: -2,
  code: 'ENOENT',
  syscall: 'open',
  path: 'web/dist-bundle/.vite/manifest.json'
}

Node.js v22.14.0
```
- `node scripts/loc.mjs` (cwd: `.`) exit 0
- Fix for the `bundle.mjs` ENOENT above: `vite build --outDir web/dist-bundle` resolves the path against the Vite `root` (`web/`), so the build went to `web/web/dist-bundle`. The script now passes an absolute path through `OUT_DIR` only.
- `node scripts/bundle.mjs` (cwd: `.`) exit 0
- `MODEL_MODE=real OPENROUTER_MODEL=openai/gpt-4o-mini RUNS=1 npx playwright test tests/t3-double.spec.ts` (suite `real-t3-double`, server health {"ok":true,"mode":"real","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/real-t3-double.json`. Server log: `results/raw/real-t3-double.server.log`.
- `MODEL_MODE=real OPENROUTER_MODEL=openai/gpt-4o-mini RUNS=1 REVISIT_WAIT_MS=5000 npx playwright test tests/t4-revisit.spec.ts` (suite `real-t4-revisit-5s`, server health {"ok":true,"mode":"real","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/real-t4-revisit-5s.json`. Server log: `results/raw/real-t4-revisit-5s.server.log`.
- `OPENROUTER_MODEL=openai/gpt-4o-mini ./scripts/run-real.sh` (cwd: `.`) exit 0
- FAILURE (my harness bug, found by reading the raw runs, not by a test failure): `waitSettled()` in `tests/helpers.ts` returned `full-text` as soon as the panel text equalled the expected answer, without checking the server. Two effects: (a) on SWR revisits the panel first shows the old cached 770 chars, so the check passed after 3 ms while SWR was still appending a new stream onto that text. The saved `finalLength` (831) and the 302 ms time were mid-stream snapshots, and `serverCalls` showed the second call `running:10`. (b) On first visits, Back could be clicked in the roughly 50 ms between the last visible chunk and the end of the HTTP stream (the mock sends `text-end` and `finish` parts 25 ms apart after the last delta). That made the SWR workaround variant resubscribe in 1 of 5 runs (5 s) and 2 of 5 runs (70 s), because it only records the finished answer when the stream ends. Fix: `waitSettled` now also requires that no model call is `running` on the server. I discarded the affected suites and reran `t2-cancel`, `t4-revisit-5s`, `t6-server-cache` and `t4-revisit-70s`. `t1-smoothness` and `t3-double` are kept: they read their numbers from the last text change and from counters 300 ms after settle, and every raw run there shows the single server call as `completed`.
- `npx playwright test tests/t2-cancel.spec.ts` (suite `t2-cancel`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 35, consolidated into `results/t2-cancel.json`. Server log: `results/raw/t2-cancel.server.log`.
- `REVISIT_WAIT_MS=5000 npx playwright test tests/t4-revisit.spec.ts` (suite `t4-revisit-5s`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 35, consolidated into `results/t4-revisit-5s.json`. Server log: `results/raw/t4-revisit-5s.server.log`.
- `REVISIT_WAIT_MS=5000 SERVER_CACHE=1 CONFIGS=default npx playwright test tests/t4-revisit.spec.ts` (suite `t6-server-cache`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":true}) exit 0. Raw runs saved: 20, consolidated into `results/t6-server-cache.json`. Server log: `results/raw/t6-server-cache.server.log`.
- `REVISIT_WAIT_MS=70000 npx playwright test tests/t4-revisit.spec.ts` (suite `t4-revisit-70s`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 35, consolidated into `results/t4-revisit-70s.json`. Server log: `results/raw/t4-revisit-70s.server.log`.
- `./scripts/rerun-after-settle-fix.sh` (cwd: `.`) exit 0
- FAILURE (same harness gap, test 6 only): in `t6-server-cache` SWR settled after about 311 ms with 915 chars. A `SERVER_CACHE=1` replay never reaches the counting middleware, so the server reported no `running` call while the replayed stream was still being sent. Fix: the server now counts `httpStreamsInFlight` (response bodies still streaming), and `waitSettled` also waits for it to be 0. Reran `t6-server-cache` only; tests 2 and 4 never use the server cache, so every stream there goes through the model counter.
- `REVISIT_WAIT_MS=5000 SERVER_CACHE=1 CONFIGS=default npx playwright test tests/t4-revisit.spec.ts` (suite `t6-server-cache`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":true}) exit 0. Raw runs saved: 20, consolidated into `results/t6-server-cache.json`. Server log: `results/raw/t6-server-cache.server.log`.
- `node scripts/run-suite.mjs t6-server-cache tests/t4-revisit.spec.ts REVISIT_WAIT_MS=5000 SERVER_CACHE=1 CONFIGS=default` (cwd: `.`) exit 0
- `RUNS=1 npx playwright test tests/t2-cancel.spec.ts` (suite `check-newserver-t2`, server health {"ok":true,"mode":"mock","errorAfter":null,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/check-newserver-t2.json`. Server log: `results/raw/check-newserver-t2.server.log`.
- `node scripts/run-suite.mjs check-newserver-t2 tests/t2-cancel.spec.ts RUNS=1` (cwd: `.`) exit 0
- `RUNS=1 ERROR_AFTER=40 npx playwright test tests/t5-errors.spec.ts` (suite `check-newserver-t5`, server health {"ok":true,"mode":"mock","errorAfter":40,"serverCache":false}) exit 0. Raw runs saved: 7, consolidated into `results/check-newserver-t5.json`. Server log: `results/raw/check-newserver-t5.server.log`.
- `node scripts/run-suite.mjs check-newserver-t5 tests/t5-errors.spec.ts RUNS=1 ERROR_AFTER=40` (cwd: `.`) exit 0
- `node scripts/compare-check.mjs` (cwd: `.`) exit 0

## Results tables

<!-- REPORT:START -->
Generated by `node scripts/report.mjs` from: `results/bundle.json`, `results/check-newserver-t2.json`, `results/check-newserver-t5.json`, `results/check-newserver.json`, `results/env.json`, `results/loc.json`, `results/real-call-budget.json`, `results/real-chunking.json`, `results/real-t3-double.json`, `results/real-t4-revisit-5s.json`, `results/t1-smoothness.json`, `results/t2-cancel.json`, `results/t3-double.json`, `results/t4-revisit-5s.json`, `results/t4-revisit-70s.json`, `results/t5-errors.json`, `results/t6-server-cache.json`.

Cells show the median, then (minimum to maximum) when the runs differ. Times are milliseconds from the click that opened the ticket, rounded to 0.1 ms by the script. "x5" means "in 5 runs".

### Environment (results/env.json)

| Item | Value |
| --- | --- |
| Machine | Mac16,12, Apple M4, 16 GB |
| macOS | 26.6.2 (25G83) |
| Node | v22.14.0 |
| npm | 10.9.2 |
| Chromium (Playwright headless) | 161.0.8219.4 |
| `@hono/node-server` | 2.1.13 |
| `@openrouter/ai-sdk-provider` | 3.1.0 |
| `@playwright/test` | 1.66.1 |
| `@reduxjs/toolkit` | 2.16.0 |
| `@tanstack/react-query` | 5.108.9 |
| `@types/node` | 26.6.12 |
| `@types/react-dom` | 19.3.0 |
| `@types/react` | 19.3.4 |
| `@vitejs/plugin-react` | 6.3.1 |
| `ai` | 7.1.15 |
| `hono` | 5.0.3 |
| `react-dom` | 19.3.1 |
| `react-redux` | 9.3.1 |
| `react` | 19.3.1 |
| `swr` | 2.5.1 |
| `tsx` | 4.23.16 |
| `typescript` | 7.1.2 |
| `vite` | 8.4.4 |
| `zod` | 4.6.7 |

### Test 1: streaming smoothness

Source: `results/t1-smoothness.json`, 35 runs, Playwright exit code 0, server env `{}`.

| Library | Config | First visible chunk (ms) | Full text (ms) | Profiler commits | httpRequests | modelCalls | Final text |
| --- | --- | --- | --- | --- | --- | --- | --- |
| React Query | default | 61.1 (60.4 to 69.1) | 3265.6 (3245.7 to 3294.7) | 122 | 1 | 1 | full x5 |
| React Query | cached | 60.5 (59.1 to 61.1) | 3258.3 (3244.6 to 3268.3) | 122 | 1 | 1 | full x5 |
| SWR | default | 61.4 (60.4 to 61.6) | 3244.2 (3238.9 to 3261.8) | 121 | 1 | 1 | full x5 |
| SWR | cached | 60.4 (59.5 to 61.7) | 3247.6 (3230.3 to 3253.2) | 121 | 1 | 1 | full x5 |
| SWR (workaround variant) | default | 59.9 (59.0 to 62.1) | 3253.9 (3237.3 to 3260.4) | 123 | 1 | 1 | full x5 |
| RTK Query | default | 61.0 (60.2 to 61.3) | 3247.3 (3239.9 to 3253.3) | 123 | 1 | 1 | full x5 |
| RTK Query | cached | 61.4 (58.3 to 62.4) | 3240.1 (3222.5 to 3255.6) | 123 | 1 | 1 | full x5 |

### Test 2: cancel mid-stream (Back 500 ms after first chunk, wait 3 s, reopen)

Source: `results/t2-cancel.json`, 35 runs, Playwright exit code 0, server env `{}`.

| Library | Config | Server saw abort | chunksSentBeforeAbort | Server call after 3 s | Panel at first commit on reopen | Went back to empty | Final panel text | Extra modelCalls on reopen |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| React Query | default | 5/5 | 21 (21 to 22) | aborted x5 | partial-or-other x5 | 5/5 | full x5 | 1 |
| React Query | cached | 5/5 | 21 (20 to 21) | aborted x5 | partial-or-other x5 | 0/5 | partial x5 | 0 |
| SWR | default | 5/5 | 21 (20 to 21) | aborted x5 | partial-or-other x5 | 0/5 | longer-than-full x5 | 1 |
| SWR | cached | 5/5 | 21 | aborted x5 | partial-or-other x5 | 0/5 | longer-than-full x5 | 1 |
| SWR (workaround variant) | default | 5/5 | 21 | aborted x5 | partial-or-other x5 | 5/5 | full x5 | 1 |
| RTK Query | default | 0/5 | 0 | completed x5 | full x5 | 0/5 | full x5 | 0 |
| RTK Query | cached | 0/5 | 0 | completed x5 | full x5 | 0/5 | full x5 | 0 |

### Test 3: two panels, one summary (`?double=1`)

Source: `results/t3-double.json`, 35 runs, Playwright exit code 0, server env `{}`.

| Library | Config | httpRequests | modelCalls | Both panels same text | Panel states |
| --- | --- | --- | --- | --- | --- |
| React Query | default | 1 | 1 | 5/5 | full+full x5 |
| React Query | cached | 1 | 1 | 5/5 | full+full x5 |
| SWR | default | 1 | 1 | 5/5 | full+full x5 |
| SWR | cached | 1 | 1 | 5/5 | full+full x5 |
| SWR (workaround variant) | default | 1 | 1 | 5/5 | full+full x5 |
| RTK Query | default | 1 | 1 | 5/5 | full+full x5 |
| RTK Query | cached | 1 | 1 | 5/5 | full+full x5 |

### Test 4: revisit after 5 s

Source: `results/t4-revisit-5s.json`, 35 runs, Playwright exit code 0, server env `{"REVISIT_WAIT_MS":"5000"}`.

| Library | Config | Extra httpRequests | Extra modelCalls | Server cacheHits (whole run) | Panel at first commit on revisit | Went back to empty | Final panel text | Final length (chars, full = 770) | Revisit time to last text change (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| React Query | default | 1 | 1 | 0 | full x5 | 5/5 | full x5 | 770 | 3255.8 (3247.7 to 3269.8) |
| React Query | cached | 0 | 0 | 0 | full x5 | 0/5 | full x5 | 770 | 1.1 (1.0 to 1.2) |
| SWR | default | 1 | 1 | 0 | full x5 | 0/5 | longer-than-full x5 | 1540 | 3257.5 (3249.6 to 3265.3) |
| SWR | cached | 1 | 1 | 0 | full x5 | 0/5 | longer-than-full x5 | 1540 | 3252.0 (3246.4 to 3256.1) |
| SWR (workaround variant) | default | 0 | 0 | 0 | full x5 | 0/5 | full x5 | 770 | 1.0 (0.7 to 1.1) |
| RTK Query | default | 0 | 0 | 0 | full x5 | 0/5 | full x5 | 770 | 0.9 (0.9 to 1.1) |
| RTK Query | cached | 0 | 0 | 0 | full x5 | 0/5 | full x5 | 770 | 0.9 (0.8 to 1.1) |

### Test 4: revisit after 70 s

Source: `results/t4-revisit-70s.json`, 35 runs, Playwright exit code 0, server env `{"REVISIT_WAIT_MS":"70000"}`.

| Library | Config | Extra httpRequests | Extra modelCalls | Server cacheHits (whole run) | Panel at first commit on revisit | Went back to empty | Final panel text | Final length (chars, full = 770) | Revisit time to last text change (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| React Query | default | 1 | 1 | 0 | full x5 | 5/5 | full x5 | 770 | 3255.8 (3250.5 to 3267.7) |
| React Query | cached | 0 | 0 | 0 | full x5 | 0/5 | full x5 | 770 | 1.1 (0.8 to 1.1) |
| SWR | default | 1 | 1 | 0 | full x5 | 0/5 | longer-than-full x5 | 1540 | 3253.7 (3248.7 to 3263.1) |
| SWR | cached | 1 | 1 | 0 | full x5 | 0/5 | longer-than-full x5 | 1540 | 3255.4 (3247.0 to 3258.1) |
| SWR (workaround variant) | default | 0 | 0 | 0 | full x5 | 0/5 | full x5 | 770 | 0.8 (0.7 to 0.9) |
| RTK Query | default | 1 | 1 | 0 | empty x5 | 0/5 | full x5 | 770 | 3257.7 (3254.7 to 3264.4) |
| RTK Query | cached | 0 | 0 | 0 | full x5 | 0/5 | full x5 | 770 | 0.9 (0.8 to 1.0) |

### Test 6: revisit after 5 s with SERVER_CACHE=1

Source: `results/t6-server-cache.json`, 20 runs, Playwright exit code 0, server env `{"REVISIT_WAIT_MS":"5000","SERVER_CACHE":"1","CONFIGS":"default"}`.

| Library | Config | Extra httpRequests | Extra modelCalls | Server cacheHits (whole run) | Panel at first commit on revisit | Went back to empty | Final panel text | Final length (chars, full = 770) | Revisit time to last text change (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| React Query | default | 1 | 0 | 1 | full x5 | 5/5 | full x5 | 770 | 1435.6 (1412.9 to 1444.5) |
| SWR | default | 1 | 0 | 1 | full x5 | 0/5 | longer-than-full x5 | 1540 | 1427.7 (1403.4 to 1434.8) |
| SWR (workaround variant) | default | 0 | 0 | 0 | full x5 | 0/5 | full x5 | 770 | 0.9 (0.8 to 1.0) |
| RTK Query | default | 0 | 0 | 0 | full x5 | 0/5 | full x5 | 770 | 1.0 (0.6 to 1.1) |

### Test 5: error after 40 chunks (`ERROR_AFTER=40`)

Source: `results/t5-errors.json`, 35 runs, Playwright exit code 0, server env `{"ERROR_AFTER":"40"}`.

| Library | Config | Panel shows at end of window | Ever showed an error | modelCalls | Client retries | Call start times (ms after first call, run 1) | Error text (run 1) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| React Query | default | error + partial text x5 | 5/5 | 4 | 3 | 0, 2164, 5312, 10461 | Error: network error |
| React Query | cached | error + partial text x5 | 5/5 | 4 | 3 | 0, 2151, 5304, 10448 | Error: network error |
| SWR | default | error + partial text x5 | 5/5 | 1 | 0 | 0 | Error: network error |
| SWR | cached | error + partial text x5 | 5/5 | 1 | 0 | 0 | Error: network error |
| SWR (workaround variant) | default | error + partial text x5 | 5/5 | 1 | 0 | 0 | Error: network error |
| RTK Query | default | partial text only x5 | 0/5 | 1 | 0 | 0 | none |
| RTK Query | cached | partial text only x5 | 0/5 | 1 | 0 | 0 | none |

### Duplicate model calls per scenario (medians)

| Library | Config | Test 3: modelCalls for 2 panels | Test 4 (5 s): extra modelCalls on revisit | Test 4 (70 s): extra modelCalls on revisit | Test 2: extra modelCalls on reopen after cancel |
| --- | --- | --- | --- | --- | --- |
| React Query | default | 1 | 1 | 1 | 1 |
| React Query | cached | 1 | 0 | 0 | 0 |
| SWR | default | 1 | 1 | 1 | 1 |
| SWR | cached | 1 | 1 | 1 | 1 |
| SWR (workaround variant) | default | 1 | 0 | 0 | 1 |
| RTK Query | default | 1 | 0 | 1 | 0 |
| RTK Query | cached | 1 | 0 | 0 | 0 |

### Lines of code (results/loc.json)

Method: non-blank lines that are not // or /* */ comments, per file.

| Folder | Total | Main variant only | Files counted |
| --- | --- | --- | --- |
| `web/src/rq` | 51 | 36 | `rq/SummaryPanel.tsx` 11, `rq/main.tsx` 16, `rq/useSummary.ts` 24 |
| `web/src/swr` | 73 | 36 | `swr/SummaryPanel.tsx` 14, `swr/main.tsx` 11, `swr/useSummary.ts` 20, `swr/useSummaryCached.ts` 28 |
| `web/src/rtk` | 56 | 56 | `rtk/SummaryPanel.tsx` 7, `rtk/api.ts` 32, `rtk/main.tsx` 11, `rtk/store.ts` 6 |
| `web/src/baseline` | 23 | 23 | `baseline/main.tsx` 23 |
| `web/src/shared` | 140 | 140 | `shared/Dashboard.tsx` 47, `shared/SummaryView.tsx` 29, `shared/instrument.ts` 40, `shared/readTextStream.ts` 23, `shared/tickets.ts` 1 |

React Query "main variant only" excludes the array-of-chunks variant (15 lines). SWR "main variant only" excludes the cache workaround variant (37 lines: web/src/swr/useSummaryCached.ts 28; web/src/swr/SummaryPanel.tsx (SummaryPanelWorkaround + its import) 5; web/src/swr/main.tsx (lines mentioning the workaround) 4).

### Bundle size (results/bundle.json)

Method: sum over JS files loaded by each HTML entry, gzip level 9, brotli quality 11, NO_PROFILING=1 build. Sizes in bytes.

| Entry | Raw JS | gzip | brotli | gzip vs baseline | brotli vs baseline |
| --- | --- | --- | --- | --- | --- |
| baseline | 227204 | 71356 | 61547 | 0 | 0 |
| rq | 261322 | 81326 | 70667 | +9970 | +9120 |
| swr | 240970 | 77227 | 66920 | +5871 | +5373 |
| rtk | 313500 | 99321 | 86935 | +27965 | +25388 |

### Real model: test 3

Source: `results/real-t3-double.json`, 7 runs, Playwright exit code 0, server env `{"MODEL_MODE":"real","OPENROUTER_MODEL":"openai/gpt-4o-mini","RUNS":"1"}`.

| Library | Config | httpRequests | modelCalls | Total tokens (AI SDK usage) | Cost (USD, OpenRouter metadata) |
| --- | --- | --- | --- | --- | --- |
| React Query | default | 1 | 1 | 362 | 0.000107 |
| React Query | cached | 1 | 1 | 374 | 0.000114 |
| SWR | default | 1 | 1 | 379 | 0.000117 |
| SWR | cached | 1 | 1 | 346 | 0.000097 |
| SWR (workaround variant) | default | 1 | 1 | 359 | 0.000105 |
| RTK Query | default | 1 | 1 | 350 | 0.000100 |
| RTK Query | cached | 1 | 1 | 379 | 0.000117 |

### Real model: test 4 (5 s)

Source: `results/real-t4-revisit-5s.json`, 7 runs, Playwright exit code 0, server env `{"MODEL_MODE":"real","OPENROUTER_MODEL":"openai/gpt-4o-mini","RUNS":"1","REVISIT_WAIT_MS":"5000"}`.

| Library | Config | httpRequests | modelCalls | Total tokens (AI SDK usage) | Cost (USD, OpenRouter metadata) |
| --- | --- | --- | --- | --- | --- |
| React Query | default | 2 | 2 | 729 | 0.000217 |
| React Query | cached | 1 | 1 | 393 | 0.000126 |
| SWR | default | 2 | 2 | 727 | 0.000216 |
| SWR | cached | 2 | 2 | 718 | 0.000210 |
| SWR (workaround variant) | default | 1 | 1 | 345 | 0.000097 |
| RTK Query | default | 1 | 1 | 366 | 0.000109 |
| RTK Query | cached | 1 | 1 | 354 | 0.000102 |

### Real model vs mock: chunking (one run)

| Source | Text chunks seen by the server | Visible text changes in the panel | First chunk after model call start (ms) | Model call duration (ms) | Final length (chars) |
| --- | --- | --- | --- | --- | --- |
| mock (t1-smoothness, rq default, run 1) | 120 | 121 | 56 | 3339 | 770 |
| real (real-t3-double, rq default, run 1, openai/gpt-4o-mini) | 117 | 38 | 5964 | 7447 | 636 |
<!-- REPORT:END -->
- `node scripts/report.mjs --check` (cwd: `.`) exit 0

## Surprises and disagreements

Checked against the five expectations in the prompt. The source of each claim is the table named in brackets.

1. "React Query with the `cached` config makes one model call on revisit." The run made one model call in total and 0 extra calls on the revisit, at both 5 s and 70 s (Test 4 tables). If "one model call on revisit" meant one new call when revisiting: EXPECTED 1, GOT 0. If it meant one call for the whole scenario, it matches.
2. "SWR's subscription calls the model again on revisit." Matches: 1 extra model call at 5 s and at 70 s, for both `default` and `cached` (Test 4). Not expected: the new stream is appended to the cached answer, so the panel ends with 1540 chars instead of 770 (Test 4 "Final length"). The documented "keep the answer" options in the `cached` config changed nothing.
3. "RTK Query keeps the answer within 60 seconds and loses it after." Matches for `default`: 0 extra calls at 5 s; at 70 s, 1 extra call and the panel starts empty (Test 4, 70 s). With `cached` (`keepUnusedDataFor: 3600`) it keeps the answer at 70 s (0 extra calls).
4. "All three dedupe two panels into one model call." Matches: 1 httpRequest and 1 modelCall for every library and config, with both panels showing the same text in 5/5 runs (Test 3). The real-model pass also shows 1 call per library (Real model: test 3).
5. "Cancelling aborts the model call on the server." EXPECTED abort for all three, GOT abort for React Query and SWR (5/5) but not for RTK Query (0/5 server aborts; the call completed in the background, 120 chunks) (Test 2). RTK Query only aborts when the cache entry is removed, `keepUnusedDataFor` seconds after unmount.

Other results that the article should not miss:

- React Query `cached` after a cancel: on reopen, the panel shows the partial text (114 to 119 chars of 770, from `reopen.finalLength` in `results/t2-cancel.json`) and never fetches again: 0 extra model calls, final state `partial` in 5/5 runs (Test 2). With `staleTime: Infinity` the half-written answer counts as fresh data. With the `default` config, the same reopen restarts the stream and ends with the full text.
- SWR after a cancel: the reopened panel shows the old partial text, then appends a full new stream to it (884 to 889 chars, Test 2 final state `longer-than-full`).
- Errors (Test 5): React Query shows no error for 11.6 to 11.7 s (first sample with an error, 100 ms sampling, all 10 React Query runs) while it retries 3 times, restarting the text from the beginning each time. It then shows the error plus partial text, and makes 4 model calls in total. SWR shows the error plus partial text right away and makes 1 call. RTK Query shows partial text only, never an error, and makes 1 call.
- With `SERVER_CACHE=1` (Test 6), React Query and SWR still send the second HTTP request, but `modelCalls` does not rise (0 extra, 1 cache hit), so the revisit costs no model call. SWR still doubles the text, because the replay is appended to the cached answer. RTK Query and the SWR workaround send no second request at all.
- Bundle (results/bundle.json), gzip over the baseline: SWR +5871 B, React Query +9970 B, RTK Query +27965 B (the RTK figure includes Redux, React Redux and Immer).
- Real model (`openai/gpt-4o-mini`): 117 text chunks at the server became 38 visible panel updates in the browser, against 120 chunks and 121 updates with the mock. The first chunk arrived 5964 ms after the model call started, in one run (Real model vs mock: chunking). Request and call counts per library matched the mock results (Real model tables).
- Harness lessons that change the numbers if ignored: React strips `<Profiler>` callbacks in production builds (use `react-dom/profiling`), and the `vite preview` proxy turned a broken upstream stream into a request that never ends, so no library could show an error through it.

## Screenshot candidates

Start the server and preview first: `npm run build && npm run server` in one terminal, `npm run preview` in another. Open Chrome DevTools, Network tab, filter `summary`.

1. SWR doubled text on revisit. Open `http://localhost:4173/swr.html?config=default`, click T-1001, wait for the summary to finish, click Back, wait 5 s, click T-1001 again. The panel shows the full summary, then the same summary again appended after it, and the Network tab shows a second `POST /api/summary/T-1001`.
2. React Query second request on revisit versus none with `cached`. Do the same steps on `rq.html?config=default` (second request, and the panel empties and streams again), then on `rq.html?config=cached` (no second request, instant full text).
3. React Query `cached` stuck on a partial answer. Open `rq.html?config=cached`, click T-1001, click Back about half a second after text appears, wait 3 s, reopen. The panel shows a cut-off sentence and no new request ever appears.
4. RTK Query keeps streaming after unmount. Open `rtk.html?config=default`, click T-1001, click Back right after text appears. The Network tab request stays pending and completes. Reopen to see the full answer with no new request.
5. RTK Query after 70 s. Same page: finish a stream, click Back, wait 70 s, reopen. The panel starts empty and a second request appears.
6. Error states side by side. Restart the server with `ERROR_AFTER=40 npm run server`, then open T-1001 on `rq.html`, `swr.html` and `rtk.html`. SWR shows "Error: network error" above partial text at once. React Query restarts the text three times before showing the error (about 12 s). RTK Query shows partial text and nothing else; the console shows `summary stream failed TypeError: network error`.
7. Two panels, one request. Open `rq.html?double=1` (or swr, rtk), click T-1001: two panels stream the same text and the Network tab has one request.
8. A request that costs nothing. Restart with `SERVER_CACHE=1 npm run server`, run step 2 on `rq.html?config=default`, then open `http://localhost:8791/api/stats`: `httpRequests` is 2, `modelCalls` is 1, `cacheHits` is 1.

## Open questions

- Expectation 1 is ambiguous ("makes one model call on revisit"). The data shows 0 extra calls on revisit and 1 in total; the author should pick the wording.
- React Query `cached` after a cancel: I see the partial data kept as fresh `success` data, and in the source each chunk is written with `setQueryData`. I did not trace why the cancel-with-revert on unmount does not roll that back, so the exact mechanism is unconfirmed. It may be worth an issue on TanStack Query, or `refetchMode` / `retryOnMount` settings may change it. Not tested.
- The two `t4-revisit-5s` runs that stalled for minutes in the first full run (logged under Test runs) passed on rerun. I believe it was the machine, not the libraries, but I cannot prove it.
- The real-model pass is 1 run per library per config with one model (`openai/gpt-4o-mini`), so treat its tokens and costs as an illustration. OpenRouter cost comes from `providerMetadata.openrouter.usage.cost`.
- No React Query v6 prerelease exists on npm (see Setup log), so the v6 test was skipped.
- The SWR workaround is my own design, not an SWR feature. A different design (for example storing `{ text, done }` in the subscription data) may have fewer lines or close the 50 ms gap described in Build 2.

