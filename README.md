# stream-once

A test project that compares how three React data libraries handle one streamed AI answer:

- TanStack Query (React Query) with `experimental_streamedQuery` (`web/src/rq/`)
- SWR with `useSWRSubscription` (`web/src/swr/`, plus a labelled cache workaround variant)
- RTK Query with `onCacheEntryAdded` (`web/src/rtk/`)

`article.md` is the build and test log. Every number in it comes from `results/*.json` through `scripts/report.mjs`.

## Layout

| Path | What it is |
| --- | --- |
| `server/` | Hono + `@hono/node-server`, streams a ticket summary with the Vercel AI SDK (`streamText`) |
| `web/` | Vite + React 19 + TypeScript, entries `rq.html`, `swr.html`, `rtk.html`, `baseline.html` |
| `tests/` | Playwright specs, one per test |
| `scripts/` | Test orchestration, measurement and report scripts |
| `results/` | JSON output (`results/raw/` holds every single run) |

## Setup

```sh
npm install
npx playwright install chromium
npm run build          # production build into web/dist (with React's profiling build, see below)
```

Requires Node 22 or newer.

## Run the server and the app by hand

```sh
npm run server         # API on http://localhost:8791
npm run preview        # production build on http://localhost:4173
```

Open `http://localhost:4173/rq.html`, `/swr.html`, `/rtk.html` or `/baseline.html`.

Query string flags:

| Flag | Effect |
| --- | --- |
| `?config=default` / `?config=cached` | library defaults, or the "keep the answer" settings |
| `?double=1` | renders the summary panel twice (dedupe test) |
| `?variant=chunks` | React Query: array-of-chunks variant instead of the string reducer |
| `?variant=workaround` | SWR: the cache workaround variant |

The browser calls the API server directly (`VITE_API`, default `http://localhost:8791`), not through the Vite proxy. The proxy hides broken streams, see `article.md`.

## Server environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8791` | API port |
| `MODEL_MODE` | `mock` | `mock` = `MockLanguageModelV4`, 120 chunks at 25 ms; `real` = OpenRouter |
| `OPENROUTER_API_KEY` | none | needed for `real` (keep it in `.env`, which is git-ignored) |
| `OPENROUTER_MODEL` | none | model id for `real`, for example `openai/gpt-4o-mini` |
| `REAL_CALL_LIMIT` | `40` | refuse real model calls after this many (counted in `results/real-call-budget.json`) |
| `ERROR_AFTER` | unset | the model stream throws after N chunks |
| `SERVER_CACHE` | unset | `1` = cache middleware that replays stream parts without calling the model |

Endpoints: `POST /api/summary/:ticketId`, `GET /api/stats`, `POST /api/stats/reset`, `POST /api/cache/clear`, `GET /api/expected/:ticketId` (mock answer text, used by tests).

## Build environment variables

| Variable | Meaning |
| --- | --- |
| `NO_PROFILING=1` | normal production build. Without it, `react-dom/client` is aliased to `react-dom/profiling` so `<Profiler>` works in the test build |
| `OUT_DIR` | build output folder |
| `VITE_API` | API base URL used by the browser |

## Run the tests

Each suite starts the server with the right env, makes sure `vite preview` runs, runs the Playwright spec (headless Chromium, 1 worker), and writes `results/<suite>.json`.

```sh
./scripts/run-all.sh                    # all mock suites, 5 runs per library per config (about 1.5 h)

# or one at a time:
node scripts/run-suite.mjs t1-smoothness tests/t1-smoothness.spec.ts
node scripts/run-suite.mjs t2-cancel tests/t2-cancel.spec.ts
node scripts/run-suite.mjs t3-double tests/t3-double.spec.ts
node scripts/run-suite.mjs t4-revisit-5s tests/t4-revisit.spec.ts REVISIT_WAIT_MS=5000
node scripts/run-suite.mjs t4-revisit-70s tests/t4-revisit.spec.ts REVISIT_WAIT_MS=70000
node scripts/run-suite.mjs t5-errors tests/t5-errors.spec.ts ERROR_AFTER=40
node scripts/run-suite.mjs t6-server-cache tests/t4-revisit.spec.ts REVISIT_WAIT_MS=5000 SERVER_CACHE=1 CONFIGS=default
```

Filters: `RUNS=1`, `LIBS=rq,swr`, `CONFIGS=default`.

Real model pass (tests 3 and 4, once per library per config):

```sh
./scripts/run-real.sh                   # reads .env, uses OPENROUTER_MODEL (default openai/gpt-4o-mini)
```

## Measurements and report

```sh
node scripts/env.mjs        # results/env.json
node scripts/loc.mjs        # results/loc.json
node scripts/bundle.mjs     # results/bundle.json (NO_PROFILING=1 build into web/dist-bundle)
node scripts/report.mjs     # writes the tables into article.md
node scripts/report.mjs --check   # fails if article.md does not match results/*.json
```

`scripts/log.mjs "<Section>" -- <command>` runs a command and logs it with its exit code into a section of `article.md`.
