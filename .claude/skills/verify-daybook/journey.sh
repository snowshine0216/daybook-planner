#!/bin/bash
set -eu
[[ ${1:-} =~ ^J[0-9]+[a-z]?$ ]] || { echo "Expected a journey ID such as J6" >&2; exit 2; }
mkdir -p output/playwright
  RUN_DIR="$(mktemp -d "./output/playwright/daybook-XXXXXXXX")"
  export RUN_DIR="$PWD/${RUN_DIR#./}"
  echo "$RUN_DIR"
  scratch=$(mktemp -d)
  trap 'if [ -n "${pid:-}" ]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; fi; rm -rf "$scratch"' EXIT
  trap 'exit 130' INT TERM
  export TMPDIR="$scratch"
  export DAYBOOK_DATA_DIR="$scratch/data" DAYBOOK_CASES_DIR="$scratch/cases"
  export E2E_LIVE=0 DAYBOOK_LLM_REPLAY="$PWD/verification/journeys/replay"
  DAYBOOK_PORT=0 node server/main.mjs >"$RUN_DIR/server.log" 2>&1 &
  pid=$!
  for attempt in {1..100}; do
    grep -q 'Daybook on' "$RUN_DIR/server.log" && break
    kill -0 "$pid"
    sleep .1
  done
  url=$(awk '/Daybook on/{print $3}' "$RUN_DIR/server.log")
  test -n "$url"
  export E2E_PORT="${url##*:}"
  grep -F "$url (data: $DAYBOOK_DATA_DIR)" "$RUN_DIR/server.log"
  kill -0 "$pid"
  node --input-type=module - "$url" <<'JS'
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
const url = process.argv[2]
const read = async path => (await fetch(url + path)).json()
assert.deepEqual(await read('/api/health'), { ok: true, store: 'server' })
assert.deepEqual(await read('/api/data/items'), [])
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ timezoneId: 'Asia/Shanghai' })
  await page.clock.setFixedTime(new Date('2026-12-16T05:30:00+08:00'))
  await page.goto(url + '/#day')
  await page.locator('#qa-title').waitFor({ state: 'visible' })
  assert.deepEqual(await read('/api/data/briefs'), [])
  console.log('Day ready')
} finally { await browser.close() }
JS
  cat >"$scratch/config.mjs" <<'JS'
import { pathToFileURL } from 'node:url'
const root = process.cwd()
const { default: base } = await import(pathToFileURL(root + '/playwright.config.mjs'))
export default { ...base, webServer: undefined, testDir: root + '/verification/journeys' }
JS
  npm run e2e -- --config "$scratch/config.mjs" --output "$RUN_DIR/results" --trace on --grep " $1 "
