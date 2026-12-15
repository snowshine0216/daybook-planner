# Handoff

## Active work

- Goal and accepted scope: turn Daybook into a local-first LLM planning coach. Spec `docs/SPEC.md` (APPROVED v2) and tasks `tasks/plan.md` T0–T17 (APPROVED v2). The whole backlog and local scoped commits are authorized. Checkpoints with Snow come after T3 (done: nothing to decide), T10 and T17.
- Spec and ticket links: `docs/SPEC.md` (§15 lists post-approval clarifications), `tasks/plan.md`, `verification/feature-map.md`.
- Integration branch and current commit: `feat/llm-coach` @ `1f10a76` (feat T4). `origin` exists. No push, PR or merge without Snow's go-ahead.
- Ready, active and blocked tickets:
  - T4: built; the fresh-context grade is running → `verification/verdicts/T4.md`.
  - Next ready: T5.
- Active owned worktrees: none (the T3-fix worktree in `~/Work/agent/daybook-t4` was merged and removed).

## Evidence and decisions

| Task | Verify run | Verdict |
|---|---|---|
| T0 | `20261215T092714Z` | PASS |
| T1 | `20261215T093136Z` | PASS |
| T2 | `20261215T094753Z` | PASS on re-grade. S6, N5, N10, N13, N14 fixed in `f42572a`; live smoke re-run in `f16e0cb` |
| T3 | `20261215T095440Z` | PASS on re-grade. N1–N7 fixed in `815bee3`; the T5 grader should cover these |
| T4 | `20261215T100454Z` | grade pending |

Unit totals and journeys: 145 unit tests plus J0, J1 and J2. `node scripts/check-rules.mjs` reports 0 new violations, 9 baselined.

Decisions already made:
- **Replay mode** (`DAYBOOK_LLM_REPLAY`, file or folder) is how journeys exercise LLM features offline through the real gateway. Recordings are made with `scripts/record-replay.mjs <name>` (one live, traced call).
- **Spans.** The browser writes spans via `POST /api/traces/spans`. T5 must write validate / repair / fallback / apply spans, and T9 reads them.
- **Pursuit prerequisites.** Stored as `prerequisites[]` (ids). The scheduler takes a single `after`; `toScheduleInput` uses the first active prerequisite.
- **Intake drafts.** Only URLs found in the user's text survive; missing URLs are attached by line match. A missing or past deadline is left empty and must be filled before saving.

Known gaps and nits, carried forward:
- T1 D6/D7/D9: fsync, cross-process lock, snapshot race. Revisit at T14.
- T2 N2: trace shape vs spec. N9: two processes appending to the same day file.
- T3 D5: greedy is not optimal on about 5% of tiny inputs, and its shortfall is worded as "could not fit" rather than as infeasible.
- Holiday peak bands are not in `config/prices.json`.

## Resume

Remaining work, in dependency order:
1. Read `verification/verdicts/T4.md`. On FAIL: fix, re-verify and re-grade. Commit the verdict separately from code.
2. T5: Plan flow. Arrange → LLM propose (`schedule.propose`) → `validateSchedule` → one repair → `greedySchedule` fallback → checks panel → accept → linked items → undo. Write the outcome and spans. J3 runs replay plus one live call.
3. Then T6 → T17 in order. Checkpoint with Snow after T10.

Environment: see `FACTS.md`. Load the keys before any live call (key names only: `DEEPSEEK_API_KEY`, `DASHSCOPE_API_KEY`, `DASHSCOPE_BASE_URL`):

```
source ~/.zshrc; set -a; source ../agent-eval-lab/.env; set +a
```

Exact next action: read `verification/verdicts/T4.md`, then start T5 with a failing test for the plan-flow pipeline (`js/lib/plan-flow.js`).
