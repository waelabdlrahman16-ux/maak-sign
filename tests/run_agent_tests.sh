#!/usr/bin/env bash
# Offline tests for the server functions: fake model, fake database, no network, no keys.
# Usage (from the repo root): tests/run_agent_tests.sh      Needs Deno 2.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
cp "$ROOT"/supabase/functions/maak-agent/*.ts "$T"/
sed -i.bak '/jsr:@supabase\/functions-js/d' "$T"/index.ts && rm -f "$T"/index.ts.bak   # the edge-runtime types need the network
cp "$ROOT"/supabase/functions/maak-case/index.ts "$T"/maak-case.ts
cp "$ROOT"/supabase/functions/maak-push/index.ts "$T"/maak-push.ts
cp "$ROOT"/tests/agent_mock_test.ts "$ROOT"/tests/agent_guard_test.ts "$ROOT"/tests/guard_test.ts "$ROOT"/tests/app_errand_contract_test.ts "$ROOT"/tests/errand_tools_test.ts "$T"/
cp "$ROOT"/app/app.js "$T"/app_app.js
cp "$ROOT"/deep/meta.json "$T"/deep_meta.json
cp "$ROOT"/tests/fixtures/app_next_payloads.json "$T"/app_next_payloads.json   # v36: what the app sent in tools/qa/next_step_ui.js
cd "$T"
echo "== guard unit tests";   deno test --quiet --allow-read guard_test.ts
echo "== errand tools unit tests (read-only, packs sourced)"; deno test --quiet --allow-read errand_tools_test.ts
echo "== agent mock test";    deno run --allow-env --allow-net --allow-read agent_mock_test.ts | tee mock.out
! grep -q '^FAIL' mock.out
echo "== agent guard test";   deno run --allow-env --allow-net --allow-read agent_guard_test.ts
echo "== app contract (every errand and next_step payload the v2 app sends, through the real handler)"
deno run --allow-env --allow-net --allow-read app_errand_contract_test.ts
