# Handoff

## Active work

- Goal and accepted scope: turn Daybook into a local-first LLM planning coach. Spec `docs/SPEC.md` (APPROVED v2) and tasks `tasks/plan.md` T0–T17 (APPROVED v2). The whole backlog and local scoped commits are authorized. Checkpoints with Snow come after T3 (done: nothing to decide), T10 and T17.
- Spec and ticket links: `docs/SPEC.md` (§15 lists post-approval clarifications; new rows for T5 NS1/NS2, T6 editing, T7 week targets by days), `tasks/plan.md`, `verification/feature-map.md`.
- Integration branch and current commit: `feat/llm-coach` @ `478d585`. `origin` exists. No push, PR or merge without Snow's go-ahead.
- Ready, active and blocked tickets:
  - T4: **PASS** on re-grade at `2ce5aa0`.
  - T5: **PASS** on re-grade at `6a18c5b` (verdict committed). Its follow-ups NS1, NS2, NN1, NN2, NN3 and NN5 are fixed in `b7efbaa`. NN4 (shortfall reason wording for a far deadline) is still open.
  - T6: graded FAIL at `6a18c5b` (B1 controls clipped at ≤1280px; S1–S5; N1–N7). Everything is fixed in `b7efbaa`, adding J10b and a J11 replay with the pin. Re-grade running on an export (`/tmp/t6regrade`, ports 4329/4330) → `verification/verdicts/T6.md`.
  - T7: built. The pure core is in `281dc95` and `2e5bbff`, actions and views in `777e783`, wiring plus J12 in `478d585`. Grade running (`/tmp/t7grade`, ports 4331/4332) → `verification/verdicts/T7.md`.
  - **For Snow at the T10 checkpoint:** NS2, the meaning of the daily cap. I chose "all pursuit hours on that day, including done or passed blocks today" (SPEC §15 row). The alternative is "hours still to do".
- Active owned worktrees: none.

## Evidence and decisions

| Task | Verify run | Verdict |
|---|---|---|
| T0 | `20261215T092714Z` | PASS |
| T1 | `20261215T093136Z` | PASS |
| T2 | `20261215T094753Z` | PASS on re-grade |
| T3 | `20261215T095440Z` | PASS on re-grade. The T5 grader confirmed N1–N7 fixed |
| T4 | `20261215T133114Z` | PASS on re-grade (`c133145` FAIL → fixes → PASS, verdict in `d1bc00f`) |
| T5 | `20261215T135850Z` | PASS on re-grade |
| T6 | `20261215T141839Z` | first grade FAIL; fixed in `b7efbaa`; re-grade pending |
| T7 | `20261215T142411Z` | grade pending |

Unit totals and journeys: 300 unit tests. Journeys (8):

| Journey | Checks |
|---|---|
| J0 | 5 |
| J1 | 6 |
| J2 | 15 |
| J3 | 17 |
| J10 | 12 |
| J10b | 10 |
| J11 | 11 |
| J12 | 14 |

All pass. `node scripts/check-rules.mjs` reports 0 new violations, 9 baselined.

Decisions already made:
- **Replay mode** (`DAYBOOK_LLM_REPLAY`) is how journeys exercise LLM features offline. Re-record with `scripts/record-replay.mjs <name>`, which makes one live, traced call. J3 was re-recorded for `schedule@2`.
- **Scheduler input contract** (SPEC §15):
  - `planned: {date: hours}` counts toward the cap;
  - `byDay` free time;
  - `laterHours` (even-pace share for pursuits due after the horizon, until T7 week targets exist);
  - prompt `schedule@2`.
- **Manual edits (D10):**
  - Every hand edit pins the block.
  - Live checks run `validateSchedule(input, proposal, pinsOf(proposal))`.
  - A red check is marked "(from your edit)" when it is pin-caused or was green in the proposal as returned (`arrangement.baseline`).
  - Accept is always allowed; it reads "Add anyway … (N warnings)".
- **Free time:** the record is `availability/{id:'availability', byDay, overrides}`. Edits apply at once to the arrangement and are saved either "for this week only" (date overrides) or "as my weekly template" (per weekday).
- **Accept** re-checks against the current week first (stops once if a new violation appeared) and is guarded against double clicks (`status: 'accepting'`).
- **T6 editing:**
  - Proposal blocks land only on grid cells (`zone.kind === 'wp'`) for hours in the 7 days that have not started.
  - The block controls sit inside the block's corner.
  - Keyboard: `js/io/grid-keys.js`.
  - Undo covers free-time toggles; the history holds `{proposal, free, input}`.
  - Pins the scheduler can't take are named in words (`pinIssues`) and keep the proposal.
  - Deleting a pursuit drops its blocks (`week.forgetPursuit`).
- **Share math (T5 NS1):** the ask is less the hours already placed in the 7 days; a pursuit whose ask is 0 is not sent.
- **T7:**
  - Week targets are computed by code, spread by days in each week (largest remainder).
  - "Expected by today" counts days passed since Monday or the goal's start.
  - The breakdown source is `llm | repaired | repair_failed`.
  - Accept writes everything (all or nothing), then switches to Plan and runs arrange.
  - Replay `j12-breakdown` matches the first goal line, so the repair request replays the same answer.
- **Action names:** intake (`discardIntake`) and arrange (`acceptArrangement` / `discardArrangement`) actions must not share names. A test guards this. Week edits live under `plan.week`.

Known gaps and nits, carried forward:
- T1 D6/D7/D9: fsync, cross-process lock, snapshot race. Revisit at T14.
- T2 N2: trace shape vs spec. N9: two processes appending to the same day file.
- T3 D5: greedy is not optimal on about 5% of tiny inputs.
- T4 re-grade nits:
  - S6: a 2-word English title can match a link's line on one generic word; a warning is shown.
  - After a partly failed save, dropping a row that was already written leaves it on disk.
  - A long link squeezes the title column in the saved table.
- Holiday peak bands are not in `config/prices.json`.

## Resume

Remaining work, in dependency order:
1. When the T6 and T7 verdicts arrive, commit each on its own (docs only). On FAIL: fix with TDD, run `npm run verify -- --task Tn`, then re-grade with a fresh grader on an export with its own ports.
2. Then T8 → T17 in order. T8 is plan export/import. Checkpoint with Snow after T10 (NS2 is on that agenda).

Gotchas:
- A journey that seeds data through the API must reload the page; a hash change alone keeps the old state.
- Playwright runs the journeys in file order (j0, j1, j10, j10b, j11, j12, j2, j3). Replay files load in name order, and the first match wins: `j11-regenerate` matches only requests carrying its pin. Each journey clears its own collections first.
- Drags in journeys go through `plan-helpers.mjs` `drag()`, which scrolls both ends into view and starts mid-element (clear of "Mark done" and the ± buttons).
- Kill orphaned e2e servers on port 4318 before re-running Playwright. Graders use 4319 and up.

Environment: see `FACTS.md`. Load the keys before any live call (key names only: `DEEPSEEK_API_KEY`, `DASHSCOPE_API_KEY`, `DASHSCOPE_BASE_URL`):

```
source ~/.zshrc; set -a; source ../agent-eval-lab/.env; set +a
```

Exact next action: read `verification/verdicts/T6.md` and `T7.md` when the graders finish and commit them. Meanwhile start T8 (plan export/import) from its row in `tasks/plan.md`.
