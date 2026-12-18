#!/usr/bin/env bash
set -euo pipefail
if [[ -n "${NETLIFY:-}" || "${CONTEXT:-}" == production ]]; then exit 1; fi
export LAB_PORT=3144
dir=$(mktemp -d)
cleanup() {
  kill "$pid" 2>/dev/null || true
  wait "$pid" || true
  rm -rf "$dir"
}
LAB_TEST_ROOT="$dir" NODE_OPTIONS="${NODE_OPTIONS:-} --require=./scripts/fixture.cjs" \
  node scripts/local-fields.mjs start -H 127.0.0.1 -p "$LAB_PORT" &
pid=$!
trap cleanup EXIT
for i in {1..100}; do
  kill -0 "$pid"
  if curl --noproxy '*' -fsS http://127.0.0.1:3144/ >/dev/null 2>&1; then break; fi
  sleep 0.5
done
curl --noproxy '*' -fsS http://127.0.0.1:3144/ >/dev/null
npm test
for mode in desktop touch permissions; do
  python -u scripts/browser-checks.py "$mode"
done
