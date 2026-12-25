#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
python3 "$ROOT/tests/native_contract_test.py"
node "$ROOT/tests/core.test.cjs"
node "$ROOT/tests/static.test.cjs"
node "$ROOT/tests/sw.test.cjs"
node "$ROOT/tests/projects.test.cjs"
python3 "$ROOT/tests/app.browser.test.py"
node tests/actioncore.test.cjs
if NODE_PATH="$(npm root -g)" node -e "require.resolve('playwright')" >/dev/null 2>&1; then
  NODE_PATH="$(npm root -g)" node tests/agent.browser.test.js
else
  echo 'SKIP: agent.browser.test.js (Playwright no está instalado en este entorno).'
fi
