# Handoff

## Active work

- Goal and accepted scope: turn Daybook into a local-first LLM planning coach. Spec `docs/SPEC.md` (APPROVED v2) and tasks `tasks/plan.md` T0–T17 (APPROVED v2). The whole backlog and local scoped commits are authorized. Checkpoints with Snow come after T3 (done: nothing to decide), T10 and T17.
- Spec and ticket links: `docs/SPEC.md` (§15 lists post-approval clarifications, including the T7 re-grade rows dated 2026-12-16 and the T9 cases dir), `tasks/plan.md`, `verification/feature-map.md`.
- Integration branch and current commit: `feat/llm-coach` @ `e85257c` (plus this handoff). `origin` exists. No push, PR or merge without Snow's go-ahead.
- Ready, active and blocked tickets:
  - T4–T9: **PASS**. T7 re-grade PASS (`f239dd9`); its 4 should-fix items (pinned week targets, kept prerequisites, cap box race, "+ Pursuit" scope cut) and nit N-b are fixed in `25c21bb` + `b362d84`.
  - T10: **PASS** (`916dc67`, verify `20261215T201455Z`). Grade follow-ups S2–S4, N1, N2, N5 fixed in `be76c1f`; report re-rendered and calibration re-picked in `e85257c`. S1 (grader independence) and N3/N4 (gold) wait for Snow.
  - **Now: checkpoint with Snow.** Agenda = `evals/results/2026-12-16/analysis.md` "Decisions for Snow":
    1. Intake gold: accept 12-24 for "before Christmas" and `skill`/`practice` as one family (→ 35/36 per model).
    2. Breakdown monthly-budget near misses: (A) month budgets in the prompt, or (B) a tolerance on the check.
    3. qwen breakdown timeouts (30/56 calls at 60 s): (A) deepseek default + 180 s breakdown timeout, or (B) qwen-nothink.
    4. Grader independence (S1): (A) schedule grader also checks the locked gold + lock the grader's app imports, or (B) an independent checker.
    5. Daily cap meaning (SPEC §15); the T7 B1 rule.
    6. Label the 6 calibration files (judge scores are in `evals/calibration/judge/`, read after labelling), then `npm run eval -- --report-only evals/results/2026-12-16`.
  - After the checkpoint: the chosen fixes (gold/grader in their own commits), then T11–T17.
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
| T7 | `20261215T184154Z` | PASS on re-grade (`f239dd9`); follow-ups fixed in `25c21bb` |
| T8 | `20261215T143242Z` | PASS (`0636abf`): 4 should-fix + nits fixed in `227c178` |
| T9 | `20261215T143943Z` | PASS (`ecc6b7f`): 3 should-fix + nits fixed in `73f9dd0` |
| T10 | `20261215T201455Z` | PASS (`916dc67`): S2–S4 + nits fixed in `be76c1f`; S1 for Snow |

Unit totals and journeys: 435 unit tests (incl. 39 eval tests). Journeys (11):

| Journey | Checks |
|---|---|
| J0 | 5 |
| J1 | 6 |
| J2 | 15 |
| J3 | 18 |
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
- **T10 evals:** `npm run eval -- --suite <name|all> --models qwen,deepseek[,qwen-nothink] --repeats 3 [--max-cny 15] [--concurrency 4] [--cases id,…] [--no-judge] [--out dir]`; `--report-only <dir>` rebuilds report.md and writes calibration picks once (live runs only). The gold lock is checked first; calls are traced as `eval.*` in `data/traces`; cost comes from the trace records; the pool is one shared queue. Judge = the other model (`judge@1`). Timed-out calls have no usage, so their cost shows ¥0 (a lower bound).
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
- T7 re-grade nits: N-a (re-keyed + re-titled goal reported "dropped"), N-c (a guessed weekly budget is not marked), N-d, N-e, N-f.
- T9 N5: `npm run traces` ignores bad arguments silently. N7: the tab bar is crowded at 390 px. N8: J14 asserts only calls and total cost. N9: the call list scrolls at 1024 px.
- Holiday peak bands are not in `config/prices.json`.

## Resume

Remaining work, in dependency order:
1. T10 checkpoint with Snow (agenda above); apply the choices (gold and graders in their own commits, never with app code), re-run the affected suites.
2. T11–T17.

Gotchas:
- A journey that seeds data through the API must reload the page; a hash change alone keeps the old state.
- Playwright runs the journeys in file order (j0, j1, j10, j10b, j11, j12, j12b, j13, j14, j2, j3). Replay files load in name order, and the first match wins. Each journey clears its own collections first.
- Gate commits on the real exit code (`npx playwright test; echo $?`), never on `| tail`.
- Regexes in tests must not hold a lone `"`, because `check-rules` counts it as a string start.
- Kill orphaned e2e servers on port 4318 before re-running Playwright. Graders use 4319 and up (the latest is 4340–4349).
- Never commit while a live eval run is going: results.json stamps the commit and dirty flag at the end of the run.

Environment: see `FACTS.md`. Load the keys before any live call (key names only: `DEEPSEEK_API_KEY`, `DASHSCOPE_API_KEY`, `DASHSCOPE_BASE_URL`):

```
source ~/.zshrc; set -a; source ../agent-eval-lab/.env; set +a
```

Exact next action: Snow answers the T10 checkpoint agenda in `evals/results/2026-12-16/analysis.md`.
