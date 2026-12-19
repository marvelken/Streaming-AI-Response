#!/bin/sh
# Runs every mock-mode suite, 5 runs per library per config. Order: shortest first.
set -u
cd "$(dirname "$0")/.."
npm run build >/dev/null
node scripts/run-suite.mjs t1-smoothness tests/t1-smoothness.spec.ts
node scripts/run-suite.mjs t2-cancel tests/t2-cancel.spec.ts
node scripts/run-suite.mjs t3-double tests/t3-double.spec.ts
node scripts/run-suite.mjs t4-revisit-5s tests/t4-revisit.spec.ts REVISIT_WAIT_MS=5000
node scripts/run-suite.mjs t5-errors tests/t5-errors.spec.ts ERROR_AFTER=40
node scripts/run-suite.mjs t6-server-cache tests/t4-revisit.spec.ts REVISIT_WAIT_MS=5000 SERVER_CACHE=1 CONFIGS=default
node scripts/run-suite.mjs t4-revisit-70s tests/t4-revisit.spec.ts REVISIT_WAIT_MS=70000
echo ALL_DONE
