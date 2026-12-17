---
name: verify-daybook
description: Verify the Daybook Planner web UI in Chrome with Playwright against the real local Node server. Use after UI or data changes, before closing a task, or when asked to prove a Daybook workflow.
---

# Verify Daybook

Read [the feature index](features/README.md) and the matching recipe first. Run from the repository root. The browser is primary. The data API supplies independent observations. The brief, trace and eval CLIs have separate coverage in the repository.

## Launch

Use Node 24, npm and installed Google Chrome. Run `source ~/.nvm/nvm.sh` on this Mac and `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci` if dependencies are missing. No login, keys, migrations or manual seed needed. The server treats missing collections as empty. Journeys prepare their own fixtures.

From the repository root run the following to launch, check readiness, drive Overview and tear down.

```sh
.claude/skills/verify-daybook/journey.sh J6
```

The helper starts node server/main.mjs on an OS-assigned loopback port with disposable data and cases, provider replay and fresh Chrome contexts. Wait for the Daybook log and “Day ready”. Only the readiness browser uses Wednesday 05:30 Shanghai time to avoid generating a brief. The helper checks that briefs are empty. Never attach to the personal app on 4317.

## Doctor

On trouble check ownership first. The block from `url=$(awk …)` through the Node heredoc checks the child log, PID, server store and empty items before opening Chrome. For a read-only recheck during a run, use the printed run directory's server.log to recover the URL and run `curl -fsS "$url/api/health" && curl -fsS "$url/api/data/items"`. Require ok=true, store=server and an array matching this journey. Never require an empty array after seeding. Opening Day can trigger a brief, so keep it out of read-only diagnostics.

## Drive

Use the Launch command for Overview. Substitute the exact ID from the index. The temporary config prevents a second server launch and keeps the repository's Chrome settings and reporters. For an exploratory pass, try one additional user action in the isolated browser block after Day is ready, without changing journey prerequisites. Record new paths in the map and journeys.

## Evidence

Inspect the printed directory after exit. Match the action in `results/**/trace.zip` (open with `npx playwright show-trace` and the actual file path) to the resulting screen in `J6/*.png`, assertions in `J6/checks.json` and status in `playwright.json`. Substitute the selected ID. Require a successful exit, all named checks true and visually correct screens. Report missing paths, broken layouts and unmet fixtures as failures. Never weaken checks.

Use real controls for the behavior under test. Reserve fixture writes for setup. Compare persisted records, downloads or snapshots with the UI. Replay only at the gateway's provider boundary. For model journeys inspect stored traces for replay attribution and observe outbound traffic before claiming no external calls. Browser traces alone cannot show server egress. Keep artifacts local.

For task closure run the full `npm run verify -- --task T0` with the actual task ID, E2E_LIVE=0, a fresh disposable DAYBOOK_DATA_DIR and a free E2E_PORT (default 4318). Serialize full runs because they share test-results. Read verification/runs/<runId>/verdict.json, step logs, checks and screenshots. Diagnose failures with debugging-and-error-recovery. Hand the run ID to grade-daybook for independent review. A focused run cannot close a task.

## Cleanup

The helper closes Chrome, stops only its own Node child and removes scratch on exit, including failure. Confirm the logged port closes and the printed directory still holds screenshots, checks and trace. For full verification Playwright owns the server. Remove only the disposable data directory you allocated after it exits. Preserve verification/runs and output/playwright.

## Helpers

The executable `journey.sh` above uses the existing Playwright journeys and verification/journeys/evidence.mjs fixture. No separate helper installation is needed.

## Mandatory completion check

Use this from the repository root for a clean committed candidate. Substitute the actual task for VFY. The temporary root also isolates the private servers started by J1 and J9.

```sh
(
  set -eu
  scratch=$(mktemp -d)
  trap 'rm -rf "$scratch"' EXIT
  TMPDIR="$scratch" DAYBOOK_DATA_DIR="$scratch/data" E2E_LIVE=0 E2E_PORT=4318 npm run verify -- --task VFY
)
```

Full verification must cover every ID in verification/feature-map.md. A PASS is ready for review only. Invoke [grade-daybook](../grade-daybook/SKILL.md) with a fresh independent reviewer, then run `npm run complete -- VFY <runId>` using the actual task and run ID. Only a successful completion check permits marking the task done. Record the verified commit, run and report path together.
