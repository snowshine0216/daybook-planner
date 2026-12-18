# Corrections ledger (Rule 5)

Every correction from Snow becomes a deterministic check. `npm run check` runs all of them.

| Id | Date | Mistake | Check |
|---|---|---|---|
| C1 | 2026-12-15 | Spec and task list were put at the repo root; they belong in `docs/` and `tasks/` | `docs-placement` rule in `scripts/rules.mjs` (test: `tests/scripts/rules.test.mjs`) |
| C2 | 2026-12-15 | Agent rules must have one source of truth: `AGENTS.md` only points to `CLAUDE.md` | `agents-pointer` rule in `scripts/rules.mjs` |
| C3 | 2026-12-16 | Intake gold was too narrow: "before Christmas" also means 12-24, and practice-like goals (SQL 窗口函数练习, 复习 asyncio, public speaking) may be `skill` or `practice` | Gold lists both readings (`evals/specs/intake.mjs` XMAS/SKILL, locked in `evals/gold.lock`); grader test "intake gold may list several accepted readings" |
| C4 | 2026-12-16 | Judge and calibration used 1–5 scores, which are slow and fuzzy to label | Binary rule in `CLAUDE.md`; test "canonical rule C4" in `tests/evals/judge.test.mjs` fails if any RUBRIC item is not a "Yes if …" question or mentions a scale; `parseJudge` rejects numbers |
| C5 | 2026-12-16 | Coach gold accepted marking a deletion request done and moving groceries without permission. An evening fixture depended on the host timezone. | Approved c07, c10 and e02 fixtures in `evals/gold.lock`, checks in `tests/evals/graders-summary-coach.test.mjs`, UTC eval runner |
| C6 | 2026-12-16 | Time slots only allowed whole hours; Free Time was hidden until after Arrange; daily recurring habits ("Every day read 30 min") were scheduled once for the whole year; tasks lacked copy/paste and recurrence. | Delta spec `docs/spec-scheduling-v2.md`; unit tests for `time.js`, minute `quickadd`, `availability` `"HH:MM"` + `ranges[]`, recurring `intake`/`schedule`/`greedy`, `recurrence.js`; journeys J15 & J16; new minute/recurring eval cases |
| C7 | 2026-12-17 | Saved custom free-time date ranges in Settings/Plan only had Remove — clicking a saved schedule could not view or edit it in place. | Unit tests in `tests/views/free-time-editor.test.mjs` (view + in-place `saveFreeTime` / `deleteFreeRange`); clickable view/edit & in-place range update asserted in `J16` |
| C8 | 2026-12-17 | The skill indexed only four journeys and grading lacked a completion check. | VFY tests compare the map, recipes and browser tests and reject completion without matching verification and grade. |
| C9 | 2026-12-18 | Cross-process writer expiry lost a successful write | `tests/server/store-ownership.test.mjs` → paused live owner outlasts staleMs; three writers retain every acknowledged record (D4) |
| C10 | 2026-12-18 | A grade accepted multiple criteria per row or a fictional path | `tests/scripts/audit.test.mjs` → each criterion requires its own row and exact evidence token |
| C11 | 2026-12-18 | A stage pass was counted for a nonexistent rule | `tests/scripts/audit.test.mjs` → a green rules stage cannot prove a nonexistent correction check |
| C12 | 2026-12-18 | Malformed windows and recurrence rules passed validation | `tests/server/document-shapes.test.mjs` → nested stored shapes reject every malformed field (D6) |
| C13 | 2026-12-18 | Indirect clocks and dynamic imports evaded analysis | `tests/scripts/audit.test.mjs` → computed clock calls and nonliteral import paths cannot bypass the core boundary |
| C14 | 2026-12-18 | Exact comparison missed schedulers refusing every feasible case | `tests/lib/schedule-reference.test.mjs` → differential exact check: small feasible & infeasible cases agree with independent reference (C08) |
| C15 | 2026-12-18 | A failed process could count as a mutation kill | `tests/scripts/mutate.test.mjs` → an unrelated exit, crash or skipped control cannot kill a mutant |
| C16 | 2026-12-18 | Trace promotion required an invented record and leaked nested values | `tests/server/incident-gateway.test.mjs` → real arrange → gateway → append/outcome fold → CLI → dedup → replay, capture off preserves traces |
| C17 | 2026-12-18 | Bare Node builtin imports and direct Date calls bypassed the pure-core boundary | `tests/scripts/pure-boundary.test.mjs` → bare/prefixed builtin inventory, literal import aliases and Date-call regressions with explicit construction controls |
| C18 | 2026-12-18 | Independent schedule reference accepted overlapping generated pairs with correct total minutes | `tests/lib/schedule-reference.test.mjs` → generated pair overlap and exact feasible controls; `greedy-generated-overlap` mutant runs the reference alone |
| C19 | 2026-12-18 | Parser-added undefined hours blocked minutes-only trace promotion | `tests/server/incident-minutes.test.mjs` → real offline CLI promotes minutes-only unscheduled trace and replays the captured violation; optional-field normalization preserves strict artifact and numeric validation |
| C20 | 2026-12-18 | A repaint during file selection detached the plan importer and lost its preview | J13 in `verification/journeys/j13-plan-file.spec.mjs` → hold a collection read, repaint during the chooser, then verify malformed and valid imports |
