#!/bin/sh
# Real model pass: tests 3 and 4 (5 s) once per library per config. Stays under REAL_CALL_LIMIT.
set -u
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
M="${OPENROUTER_MODEL:-openai/gpt-4o-mini}"
node scripts/run-suite.mjs real-t3-double tests/t3-double.spec.ts MODEL_MODE=real OPENROUTER_MODEL=$M RUNS=1
node scripts/run-suite.mjs real-t4-revisit-5s tests/t4-revisit.spec.ts MODEL_MODE=real OPENROUTER_MODEL=$M RUNS=1 REVISIT_WAIT_MS=5000
node scripts/real-chunking.mjs
