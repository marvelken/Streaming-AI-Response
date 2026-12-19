#!/bin/sh
# Reruns the suites affected by the waitSettled fix (see article.md, Test runs).
set -u
cd "$(dirname "$0")/.."
node scripts/run-suite.mjs t2-cancel tests/t2-cancel.spec.ts
node scripts/run-suite.mjs t4-revisit-5s tests/t4-revisit.spec.ts REVISIT_WAIT_MS=5000
node scripts/run-suite.mjs t6-server-cache tests/t4-revisit.spec.ts REVISIT_WAIT_MS=5000 SERVER_CACHE=1 CONFIGS=default
node scripts/run-suite.mjs t4-revisit-70s tests/t4-revisit.spec.ts REVISIT_WAIT_MS=70000
