#!/usr/bin/env bash
set -euo pipefail
if [[ -n "${NETLIFY:-}" || "${CONTEXT:-}" == production ]]; then exit 1; fi
export LOCAL_PORT=3144 RELEASE_TEST=1
if [[ "${DEV_SITE_TEST:-}" == 1 ]]; then
  unset OFF_ROUTE_FIELD_ADMIN_EMAIL
else
  export OFF_ROUTE_FIELD_ADMIN_EMAIL=owner@example.invalid
fi
dir=$(mktemp -d)
cleanup() {
  kill "$pid" 2>/dev/null || true
  wait "$pid" || true
  rm -rf "$dir"
}
LOCAL_TEST_ROOT="$dir" NODE_OPTIONS="${NODE_OPTIONS:-} --require=./scripts/identity-fixture.cjs" \
  node scripts/local-fields.mjs start -H 127.0.0.1 -p "$LOCAL_PORT" &
pid=$!
trap cleanup EXIT
for i in {1..100}; do
  kill -0 "$pid"
  if curl --noproxy '*' -fsS http://127.0.0.1:3144/ >/dev/null 2>&1; then break; fi
  sleep 0.5
done
curl --noproxy '*' -fsS http://127.0.0.1:3144/ >/dev/null
node scripts/release-tests.mjs
node --test scripts/site-tests.mjs
python -B scripts/test_layout_coverage.py
python -B -u scripts/layout-tests.py
python -u scripts/browser-release.py
python -u scripts/session-tests.py
