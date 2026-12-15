# Plan: Daybook LLM coach — task breakdown

Spec: `../SPEC.md` (approved together with this list, once). Every task: TDD where logic exists. **Done = evidence listed below exists and `grade-daybook` verdict is PASS** (Rule 1 + 3).

| # | Task | Acceptance criteria | Evidence (Rule 1) | Size |
|---|---|---|---|---|
| T0 | Repo + verification skeleton | `git init`, `feat/llm-coach`, `package.json` (scripts, Playwright dev dep), `.gitignore` (`data/`), `node:test` runs, `scripts/check-rules.mjs` (size/excuse-comment/console rules), `ONE-WAY-DOORS.md`, `verification/{feature-map.md,corrections.md}`, both skills drafted, `npm run verify` produces a verdict on the **existing** app (J0: add/drag/defer a task) | `verification/runs/<ts>/verdict.json` PASS on current app | M |
| T1 | `local-server` data API + server store | Static serving, CRUD per collection, atomic write, daily snapshot, `createServerStore` preferred in `openStore`, bulk delete blocked without confirm token | Integration tests on temp dir; journey J1 "add task → restart server → still there" with `items.json` diff | M |
| T2 | `llm-gateway` | Provider registry (qwen, qwen-nothink, deepseek), JSON mode, 60s timeout, retry once, structured errors, call log without note text, `/api/llm/status` shows key presence | Stub-server integration tests; live smoke log line per model | S |
| T3 | `scheduler` pure core | `validateSchedule` (all hard rules in SPEC §5) + `greedySchedule` fallback; **fixtures first** (known-good / known-bad, incl. the spike's qwen cap violation) | Unit tests; greedy output passes validator on all spike cases | M |
| T4 | `pursuits` model + intake | Pursuit CRUD, progress from linked done blocks, LLM intake → editable table, URLs preserved | Unit tests; J2 "type goals → table shows 3 pursuits" screenshot | M |
| T5 | Scheduling flow in UI | Plan tab: arrange → LLM → validate → repair → fallback, checks panel, accept → linked items on Week view, undo | J3 full plan journey (replay + 1 live run), `items.json` shows linked blocks | M |
| T6 | Evals: harness + `schedule` + `intake` suites | 24 + 12 cases, gold lock, runner, report writer, cross-model judge, calibration set (6 cases for you to label — the only human step) | `evals/results/<date>/report.md` for both models × 3 repeats | L |
| T7 | `notebook` | `kind` + `link` on notes (additive, old notes = thought), Notebook tab replacing Journal, filters | Unit tests; J4 learning linked to pursuit visible in Notebook + Overview row | S |
| T8 | `coach` | Chat panel, pure context builder (respects notes opt-in), proposals (schema, no delete), apply/undo, chats persisted | Unit tests (proposal schema rejects delete); J5 ask progress + apply proposal, disk diff | M |
| T9 | `overview` | KPIs, pursuit progress + at-risk rule, task table filters, notes timeline, global search | J6 filters/search counts cross-checked against data files | S |
| T10 | `proactive` | Briefs collection, morning/evening/weekly generation, once-per-period guard, `npm run brief` CLI, weekly plan as proposal | Unit tests for guard; J7 open-after-06:00 → exactly one brief after reload | M |
| T11 | Evals: `summary` + `coach` suites | Number-faithfulness grader, title-existence grader, proposal validity grader | Report updated for all 4 suites | M |
| T12 | Settings + one-way doors UI | Model per job, key status, notes-to-LLM opt-in (default off), typed-DELETE wipe with trash snapshot, export | J8 wipe requires typed DELETE, trash file exists; J9 opt-in off → context has no note text (asserted on llm-log) | S |
| T13 | Final: full eval run + review | Full `--suite all --repeats 3` both models (+ qwen-nothink), recommendation on default model, `code-review-and-quality` by fresh reviewer, HANDOFF | Final report + verdicts for all tasks | M |

Checkpoints (pause for you only if a one-way door or scope change shows up; otherwise continue): after T3, after T6 (first real eval numbers), after T13.

## Decisions likely to change

| Decision | Choice | Alternative | Reversal cost |
|---|---|---|---|
| Default model | deepseek-flash (spike latency) | qwen3.8-flash / qwen-nothink | Trivial — config |
| Scheduler | Hybrid LLM + validator + greedy | Pure LLM / pure solver | Low — isolated in `js/lib/schedule.js` |
| Storage | JSON files | SQLite | Medium — store adapter only |
