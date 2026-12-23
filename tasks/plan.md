# Plan: Daybook LLM coach — task breakdown (APPROVED v2, 2026-12-15)

Spec: `../docs/SPEC.md` (approved together with this list, once). Every task uses TDD where there is logic. **Done = the evidence listed below exists and the `grade-daybook` verdict is PASS** (Rules 1 + 3). v2 adds T2 traces, T6 manual editing, T7 roadmap, T8 plan I/O and T9 traces screen.

| # | Task | Acceptance criteria | Evidence (Rule 1) | Size |
|---|---|---|---|---|
| T0 | Verification skeleton | `package.json` (scripts, Playwright dev dep), `.gitignore` (`data/`), `node:test` runs, `scripts/check-rules.mjs` (size / excuse-comment / console / **provider-call-outside-gateway** rules), `docs/ONE-WAY-DOORS.md`, `verification/{feature-map.md,corrections.md}`, both skills drafted, `npm run verify` on the **existing** app (J0: add/drag/defer a task) | `verification/runs/<ts>/verdict.json` PASS | M |
| T1 | `local-server` data API + server store | Static serving, CRUD per collection, atomic write, daily snapshot, `createServerStore` preferred, bulk delete blocked without a confirm token | Integration tests on a temp dir; J1 "add task → restart → still there" + `items.json` diff | M |
| T2 | `traces` store + `llm-gateway` | Pure trace builder + cost calc (`config/prices.json` filled from provider pages, with source + date); JSONL append by day; span tree; outcome PATCH; provider registry (qwen, qwen-nothink, deepseek), JSON mode, 60s timeout, retry once; **exactly one trace per provider call incl. timeout/error/retry**; `/api/llm/status` | Stub-provider tests (ok / timeout / 500 / bad JSON → 1 trace each, correct status); cost unit tests on fixed usage; live smoke = 1 trace per model | M |
| T3 | `scheduler` pure core | `validateSchedule(input, proposal, pins)` (all hard rules incl. pins kept) + `greedySchedule(input, pins)`; availability = template + overrides; **fixtures first** (incl. the spike's qwen cap violation, a moved-pin case) | Unit tests; greedy passes the validator on all fixtures | M |
| T4 | `pursuits` + intake | Pursuit CRUD, progress from linked done blocks, LLM intake → editable table, URLs preserved | Unit tests; J2 "type goals → 3 pursuits" screenshot | M |
| T5 | Plan flow | Arrange → LLM → validate → repair → fallback, checks panel, accept → linked items on the Week view, undo; outcome written back to the trace; spans written for validate / repair / fallback / apply (`POST /api/traces/spans`) | J3 (replay + 1 live), `items.json` has linked blocks, trace has `outcome.user` | M |
| T6 | **Manual editing** | Week grid modes Move / Add-remove / Free time; live checks on each edit; edited blocks pinned; regenerate keeps pins; "Add anyway" with warnings; free time saved as a weekly template or a one-week override; accepted blocks still drag/resize in Day/Week | Unit tests (pin rules); J10 drag onto busy → violation → back → green; J11 regenerate keeps pin (proposal JSON asserted) | M |
| T7 | **`roadmap`**: goals → months → weeks → days | Additive goal fields, `milestones`, `weekTargets`, `roadmaps`; breakdown job; `validateRoadmap` (fixtures first); editable tree (inline edit, add/remove, pins); accept → week targets + next-7-day schedule via T5; progress rollup + pace status + burn-up | Unit tests (validateRoadmap, progress/pace on fixture data); J12 paste 2-goal roadmap → over-budget month flagged → edit → green → accept → files on disk | L |
| T8 | **`plan-io`** export / import | `daybook.plan/v1` export, Markdown progress report, JSON import with diff preview + merge (id remap), replace = typed `REPLACE` + snapshot | Round-trip property test (export → import empty → export equal except `exportedAt`); J13 merge counts match the file; replace without typed confirm rejected (server test) | M |
| T9 | **Traces screen** + error analysis | KPIs (calls, cost today/month, p50/p95, error rate), cost by job×model, filters, detail (span waterfall from `GET /api/traces/:traceId/spans`, messages, raw/parsed, violations, cost lines), labels, label counts, promote to eval case (no gold), JSONL export, `npm run traces -- --report` | J14 counts and total cost in UI = script summing `data/traces/*.jsonl`; label persisted on disk; promoted case file has no gold | M |
| T10 | Evals: harness + `schedule` + `intake` + `breakdown` | 24 + 12 + 12 cases, gold lock, runner, report (cost from traces), cross-model judge, 6 calibration cases for Snow (the only human step) | `evals/results/<date>/report.md`, both models × 3 repeats | L |
| T11 | `notebook` | `kind` + `link` (goal/pursuit/item), Notebook replaces Journal, filters | Unit tests; J4 learning linked to a goal visible in Notebook + Goals (the Overview check moved to T13, Snow 2026-12-16) | S |
| T12 | `coach` | Chat panel, pure context builder (respects notes opt-in, includes goal pace), proposals (no delete), apply/undo, chats persisted | Unit tests (schema rejects delete); J5 ask progress + apply, disk diff | M |
| T13 | `overview` | KPIs, goal + pursuit progress, task filters, notes timeline, search | J6 counts cross-checked against data files; J4 extended: the goal-linked learning shows in Overview | S |
| T14 | `proactive` | Morning/evening briefs, **Sunday check-in per goal + next week as a proposal**, once-per-period guard, `npm run brief` | Unit tests (guard); J7 one brief after reload; J8 behind-pace fixture → brief says "behind 2h" | M |
| T15 | Evals: `summary` + `coach` | Number-faithfulness, title existence, proposal validity graders | Report updated, 5 suites | M |
| T16 | Settings + one-way doors | Model per job, key status, prices + trace size, notes opt-in (off), typed-DELETE wipe with trash snapshot | J9 opt-in off → no note text in any trace (asserted on `data/traces`); wipe requires typed DELETE | S |
| T17 | Final: full eval run + review | `--suite all --repeats 3` both models (+ qwen-nothink), default-model recommendation with cost, fresh-context `code-review-and-quality`, HANDOFF | Final report + verdicts for all tasks | M |

Checkpoints with Snow (pause only for a one-way door or a scope change, otherwise continue): after T3, after T10 (first real eval numbers + cost), after T17.

## Decisions likely to change

| Decision | Choice | Alternative | Reversal cost |
|---|---|---|---|
| Default model | deepseek-flash (spike latency) | qwen3.8-flash / qwen-nothink | Trivial (config) |
| Scheduler | Hybrid LLM + validator + greedy | Pure LLM / pure solver | Low (isolated in `js/lib/schedule.js`) |
| Storage | JSON files, traces as JSONL | SQLite | Medium (store adapter only) |
| Rolling horizon | 7 days of daily blocks | Whole month | Low (one constant + the check-in job) |

## Verification workflow follow-up

| # | Task | Acceptance criteria | Evidence | Size |
|---|---|---|---|---|
| VFY | Enforce verification and independent grading | Every feature-map journey has a skill recipe and real browser test. Full verification requires every mapped journey. Task closure requires an independent PASS for the same clean revision, task and run. | Map parity and negative gate tests, full verification logs, screenshots, checks and independent verdict | M |
| GATE | Automate both skills before publication | One local command runs full replay verification and a fresh read-only grader, then checks completion. Reject ungraded pushes, changes after grading and mixed grade/code commits. Preserve the grade-only commit. CI reruns the suite, validates grade provenance and waits for owner approval. | Negative and positive gate tests, clean full run, fresh grade, installed hook and active main rules. Inspect hosted jobs and owner approval separately after publication. | M |
| TRUST | Agent trust loop hardening (C01–C15) | Register acceptance criteria and executed correction checks; add fast non-closing checks; enable no-emit JSDoc type checking and AST boundary rules; expand scheduling fuzzing, exact reference and targeted mutations; enforce cross-process writer contract and recovery; strengthen mobile framing and persistence journeys. | Full isolated `npm run verify`, mutation check, signed `TRUST` verdict covering D1–D7 and all 21 journeys. | L |
| REFLECT | Daybook Reflect & completion summaries (R0–R12, `docs/spec-reflect.md`) | Optional completion summary on manual done, daily Reflect + 深入想一想 + contextual Chinese tips, customizable 九宫格, next-day experiment follow-up, weekly/monthly 阶段回顾, Recall search, strict privacy exclusion, seeded fuzzing, bounded state models, targeted mutations, desktop/mobile J19 & J20. | Full isolated `npm run verify`, mutation check, signed `REFLECT` verdict covering V1–V10 and all 23 journeys (J0–J20). | L |

## Repo handoff layout follow-up

| # | Task | Acceptance criteria | Evidence | Size |
|---|---|---|---|---|
| HANDOFF | Resume from dated repo handoffs | Session start reads the newest `docs/handoffs/` file and falls back to legacy root `HANDOFF.md`. The folder map lists `docs/handoffs/` with `YYYY-MM-DDTHHMMSS-<slug>.md`. `AGENTS.md` points to the same resume rule. `.gitignore` ignores `.worktrees/`. Legacy root `HANDOFF.md` stays. Product code is unchanged. | `CLAUDE.md`, `AGENTS.md`, `.gitignore`; full isolated `npm run verify` and signed `HANDOFF` verdict | S |

## VPS operations

| # | Task | Acceptance criteria | Evidence | Size |
|---|---|---|---|---|
| VPS-BACKUP | Automate hosted backups and document operations | A daily timer produces a private archive of persistent Daybook data, checks the archive before publishing it, and retains the latest 30 backups. A restore rehearsal reproduces the original files. The operating guide covers Git deployment, Cloudflare, key entry, migration, backup and recovery. | Backup contract tests, deployed timer and isolated restore evidence, full gate, independent verdict | S |

## Acceptance criteria registry

| Task | Criterion ID | Evidence type | Observable outcome |
|---|---|---|---|
| TRUST | D1 | unit+gate | Every registered criterion ID and correction check is bound to executed evidence in the grade report |
| TRUST | D2 | rules+unit | Pure core and gateway boundaries are enforced through AST and import analysis without growing the baseline |
| TRUST | D3 | unit | Seeded scheduling fuzzing and an independent exact reference detect seeded violations |
| TRUST | D4 | unit | Cross-process writer contract is modeled and verified under concurrent writes and crash recovery |
| TRUST | D5 | e2e | Real UI and storage journeys verify mobile calendar framing, title containment and restart persistence |
| TRUST | D6 | typecheck+unit | Vanilla ESM no-emit checkJs and runtime boundary validation pass without build steps |
| TRUST | D7 | unit+mutate | Correction ledger requires executed checks and targeted mutations are detected |
| REFLECT | V1 | unit+gate | Accepted REFLECT criterion registry and check inventory match run and grade; empty or reduced registries are blocked |
| REFLECT | V2 | rules+typecheck+unit | Pure reflect transitions accept explicit dates/inputs; rules, checkJs and storage shape validation pass while rejecting malformed shapes |
| REFLECT | V3 | unit | Seeded fuzzing (400+ cases) over task completion, skip, edit, clear, reopen, copy, recur and delete matches independent per-occurrence reference |
| REFLECT | V4 | unit | Seeded fuzzing (400+ cases) over reflection partial saves, switches, grid customization and Unicode/HTML/boundary text preserves sibling sections |
| REFLECT | V5 | unit | Seeded calendar/date tests (400+ cases) across leap day, month end, ISO year end and DST match independent calendar reference with no rollover |
| REFLECT | V6 | unit | Bounded state models for completion, two-tab reflection saves and practice follow-up exhaust finite bounds, catch planted counterexamples, and replay races on real store |
| REFLECT | V7 | unit+e2e | Unique synthetic markers in every private field survive on disk and stay absent from plan JSON, Markdown export, AI prompts, briefs and traces (sharing off and on) |
| REFLECT | V8 | e2e | Real desktop (1440px) and mobile (390px) journeys J19 and J20 cover completion through next-day check, 九宫格, period lessons, Recall, reload, keyboard focus and privacy without regressing J0–J18 |
| REFLECT | V9 | unit+mutate | Targeted Reflect mutations fail their intended assertions while unmodified controls pass |
| REFLECT | V10 | unit+gate | Full verification logs, exact checks, browser screenshots and clean candidate identity agree on REFLECT and pass gate completion validation |
| VPS-BACKUP | B1 | unit | Verified archive reproduces planner files and traces, excludes runtime files, and catches corrupt data or unsafe members |
| VPS-BACKUP | B2 | unit | Failed backup leaves the previous archives intact; a successful run retains only its latest archives |
| VPS-BACKUP | B3 | unit | Delivery includes a persistent Singapore-time timer and documented instructions for deployment, verification and restore |
