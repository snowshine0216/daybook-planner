# Handoff

## Active work

- Goal and accepted scope: turn Daybook into a local-first LLM planning coach. Spec `docs/SPEC.md` (APPROVED v2) and tasks `tasks/plan.md` T0–T17 (APPROVED v2). The whole backlog and local scoped commits are authorized. Checkpoints with Snow come after T3 (done: nothing to decide), T10 and T17.
- Spec and ticket links: `docs/SPEC.md` (§15 lists post-approval clarifications, three new rows for T5), `tasks/plan.md`, `verification/feature-map.md`.
- Integration branch and current commit: `feat/llm-coach` @ `6a18c5b`. `origin` exists. No push, PR or merge without Snow's go-ahead.
- Ready, active and blocked tickets:
  - T4: **PASS** on re-grade at `2ce5aa0`. The leftover should-fix NS1′ (cut inside a CJK word) is fixed in `6a18c5b`.
  - T5: graded FAIL at `3886d0a` (B1 cap, B2 double accept, B3 discard). B3 is fixed in `7eecfd3`, everything else in `aea12c3`. Re-grade running → `verification/verdicts/T5.md`.
  - T6: built in `3743da1`. Grade running → `verification/verdicts/T6.md`.
  - Next ready: T7 (roadmap).
- Active owned worktrees: none.

## Evidence and decisions

| Task | Verify run | Verdict |
|---|---|---|
| T0 | `20261215T092714Z` | PASS |
| T1 | `20261215T093136Z` | PASS |
| T2 | `20261215T094753Z` | PASS on re-grade |
| T3 | `20261215T095440Z` | PASS on re-grade. The T5 grader confirmed N1–N7 fixed |
| T4 | `20261215T133114Z` | PASS on re-grade (`c133145` FAIL → fixes → PASS, verdict in `d1bc00f`) |
| T5 | `20261215T135850Z` | first grade FAIL (`d1bc00f`), fixed in `aea12c3`; re-grade pending |
| T6 | `20261215T135840Z` | grade pending |

Unit totals and journeys: 234 unit tests. Journeys:

| Journey | Checks |
|---|---|
| J0 | 5 |
| J1 | 6 |
| J2 | 15 |
| J3 | 17 |
| J10 | 12 |
| J11 | 9 |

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
1. When the T5 and T6 verdicts arrive, commit them on their own (docs only). On FAIL: fix with TDD, run `npm run verify -- --task Tn`, then re-grade with a fresh grader on an export and its own ports.
2. T7 roadmap: additive goal fields, `milestones`, `weekTargets`, `roadmaps`; the breakdown job; `validateRoadmap` with fixtures first; editable tree; accept → week targets plus a next-7-day schedule via T5; pace status; J12. Week targets should replace the interim even-pace share in `plan-flow.js` (`share`).
3. Then T8 → T17 in order. Checkpoint with Snow after T10.

Gotchas:
- A journey that seeds data through the API must reload the page; a hash change alone keeps the old state.
- Playwright runs the journeys in file order (j0, j1, j10, j11, j2, j3). Each journey clears its own collections first.
- Drags in journeys go through `plan-helpers.mjs` `drag()`, which scrolls both ends into view and starts mid-element (clear of "Mark done" and the ± buttons).
- Kill orphaned e2e servers on port 4318 before re-running Playwright. Graders use 4319 and up.

Environment: see `FACTS.md`. Load the keys before any live call (key names only: `DEEPSEEK_API_KEY`, `DASHSCOPE_API_KEY`, `DASHSCOPE_BASE_URL`):

```
source ~/.zshrc; set -a; source ../agent-eval-lab/.env; set +a
```

Exact next action: read the verdicts `verification/verdicts/T5.md` and `T6.md` when the graders finish. Meanwhile start T7 with fixtures and failing tests for `validateRoadmap` (`js/lib/roadmap.js`).
