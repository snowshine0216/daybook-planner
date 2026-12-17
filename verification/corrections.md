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
