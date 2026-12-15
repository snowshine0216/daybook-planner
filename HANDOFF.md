# Handoff

## Active work

- Goal and accepted scope: turn Daybook into a local-first LLM planning coach. Spec `docs/SPEC.md` (APPROVED v2) and tasks `tasks/plan.md` T0–T17 (APPROVED v2). The whole backlog and local scoped commits are authorized. Checkpoints with Snow come after T3 (done: nothing to decide), T10 and T17.
- Spec and ticket links: `docs/SPEC.md` (§15 lists post-approval clarifications, including the T7 re-grade rows dated 2026-12-16 and the T9 cases dir), `tasks/plan.md`, `verification/feature-map.md`.
- Integration branch and current commit: `feat/llm-coach` @ `a891651`. `origin` exists. No push, PR or merge without Snow's go-ahead.
- Ready, active and blocked tickets:
  - T4, T5, T6, T8, T9: **PASS**. The should-fix items from the T6, T8 and T9 grades are fixed (`7c99e39`, `227c178` + `a891651`, `73f9dd0`).
  - T7: the first grade was FAIL (B1: the repair rewrote the user's own asks and showed green; plus S1–S7 and N1–N15). Everything is fixed in `0c5b81e`, adding J12b. Verify run `20261215T184154Z` is clean at that commit. The re-grade runs on an export (`/tmp/t7regrade`, ports 4337–4339, one live breakdown allowed, under ¥0.20) → `verification/verdicts/T7.md`.
  - Next: T10 (evals: schedule, intake, breakdown suites), then the checkpoint with Snow.
  - **For Snow at the T10 checkpoint:**
    1. NS2, the meaning of the daily cap. I chose "all pursuit hours on that day, including done or passed blocks today" (SPEC §15). The alternative is "hours still to do".
    2. The T7 B1 rule, which is the user's call. The breakdown repair may move work but never change the user's dates, budgets or effort. A goal over its own budget is never sent to the model; instead the user gets options (SPEC §15, 2026-12-16).
- Active owned worktrees: none.

## Evidence and decisions

| Task | Verify run | Verdict |
|---|---|---|
| T0 | `20261215T092714Z` | PASS |
| T1 | `20261215T093136Z` | PASS |
| T2 | `20261215T094753Z` | PASS on re-grade |
| T3 | `20261215T095440Z` | PASS on re-grade |
| T4 | `20261215T133114Z` | PASS on re-grade |
| T5 | `20261215T135850Z` | PASS on re-grade |
| T6 | `20261215T141839Z` | PASS on re-grade (`7c86c58`) |
| T7 | `20261215T184154Z` | first grade FAIL (`6053dc7`); fixed in `0c5b81e`; re-grade pending |
| T8 | `20261215T143242Z` | PASS (`0636abf`): 4 should-fix + nits fixed in `227c178` |
| T9 | `20261215T143943Z` | PASS (`ecc6b7f`): 3 should-fix + nits fixed in `73f9dd0` |

Unit totals and journeys: 389 unit tests. Journeys (11):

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
| J12b | 16 |
| J13 | 10 |
| J14 | 8 |

All pass. `node scripts/check-rules.mjs` reports 0 new violations, 9 baselined.

Decisions already made (earlier ones are in git history of this file and in SPEC §15):
- **Replay mode** (`DAYBOOK_LLM_REPLAY`) is how journeys exercise LLM features offline. Re-record with `scripts/record-replay.mjs <name>`, which makes one live, traced call. `j12b-guard` is **crafted** on purpose: its source file says why and how to rebuild it.
- **Free time** is the record `availability/{id:'availability', byDay, overrides}`. "Max hours a day" is `{id:'daily-cap', hours}` in the same collection. It is written only when it differs from 3.
- **T7 after the grade:**
  - Repair gets only what the model may fix (`repairList`).
  - `changedAsks` rejects a repair that moved dates or budgets or cut effort.
  - `shortfallOptions` offers a later date or a higher budget.
  - Regenerate sends `keep` (pinned rows plus their ancestors) and merges by meaning (`roadmap-pins.js`).
  - Capacity subtracts `committedOf(accepted goals)` and counts today from the next hour.
  - Shape errors block accept.
  - Milestone ticks set `status: 'done'`.
- **T8 merge:** writes in batches of 25 with full rollback. File checks cover ids, duplicates, field values and links, in that order. A hand-renamed doc with nothing new under it is kept as the user's.
- **T9:** cases go to `DAYBOOK_CASES_DIR` (default `evals/cases/from-traces/`, gitignored). The labels API trims and dedupes.

Known gaps and nits, carried forward:
- T1 D6/D7/D9: fsync, cross-process lock, snapshot race. Revisit at T14.
- T2 N2: trace shape vs spec. N9: two processes appending to the same day file.
- T3 D5: greedy is not optimal on about 5% of tiny inputs.
- T5 NN4: shortfall reason wording for a far deadline.
- T6 nits:
  - undo after a pursuit delete does not restore its blocks;
  - pins can fall into the past;
  - at 390 px, the −/+ buttons cover the block number.
- T8 N3: goals carry `roadmapId`, but roadmaps are not in the plan file. N5: the round-trip property test varies only targets and items.
- T9 N5: `npm run traces` ignores bad arguments silently. N7: the tab bar is crowded at 390 px. N8: J14 asserts only calls and total cost. N9: the call list scrolls at 1024 px.
- Holiday peak bands are not in `config/prices.json`.

## Resume

Remaining work, in dependency order:
1. When the T7 re-grade arrives, commit its verdict on its own (docs only). On FAIL: fix with TDD, run `npm run verify -- --task T7` on a clean tree, then re-grade.
2. T10 (evals) → checkpoint with Snow → T11–T17.

Gotchas:
- A journey that seeds data through the API must reload the page; a hash change alone keeps the old state.
- Playwright runs the journeys in file order (j0, j1, j10, j10b, j11, j12, j12b, j13, j14, j2, j3). Replay files load in name order, and the first match wins. Each journey clears its own collections first.
- Gate commits on the real exit code (`npx playwright test; echo $?`), never on `| tail`.
- Regexes in tests must not hold a lone `"`, because `check-rules` counts it as a string start.
- Kill orphaned e2e servers on port 4318 before re-running Playwright. Graders use 4319 and up (the latest is 4339).

Environment: see `FACTS.md`. Load the keys before any live call (key names only: `DEEPSEEK_API_KEY`, `DASHSCOPE_API_KEY`, `DASHSCOPE_BASE_URL`):

```
source ~/.zshrc; set -a; source ../agent-eval-lab/.env; set +a
```

Exact next action: commit `verification/verdicts/T7.md` when the re-grader finishes, then start T10 from its row in `tasks/plan.md`.
