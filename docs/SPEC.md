# Spec: Daybook — local LLM coach, goals, scheduler, notebook, traces

Status: **APPROVED v2** (Snow: "agree", 2026-12-15) · Date: 2026-12-15 · Prototype: `prototype/ui/index.html` (screenshots in `prototype/ui/shots/`) · Spike: `prototype/spike/` · Tasks: `tasks/plan.md`

v2 changes, at Snow's request (2026-12-15): (a) every LLM call is traced with timing and actual cost, for error analysis; (b) goals/roadmaps are broken down monthly → weekly → daily and tracked; (c) plans and progress can be exported and imported; (d) the user can edit the plan and the time slots by hand. These add modules `traces`, `roadmap`, `plan-io`, plus decisions D6–D10.

## 1. Objective

Daybook is a personal day/week/month planner and journal (vanilla ES modules, no build step, data today in the Claude artifact DB or localStorage). It becomes a **local-first planning coach** for one user (Snow):

| # | Request | Capability | Module |
|---|---|---|---|
| 1 | Integrated with an LLM | Local gateway for `qwen3.8-flash` (DashScope) and `deepseek-flash` (DeepSeek-V4.1-Flash). Keys stay server-side | `llm-gateway` |
| 2 | LLM helps with tasks and tracks progress | Coach chat over tasks, goals and progress. Changes happen only through approved proposals | `coach` |
| 3 | Data saved locally | JSON files on disk via a local server, atomic writes, daily snapshots | `local-server` |
| 4 | Write down thoughts and learnings | Notebook: thought / learning / question, each linkable to a goal, pursuit or task | `notebook` |
| 5 | Oversee all tasks and notes | Overview: KPIs, goal progress, task table with filters, notes timeline, search | `overview` |
| 6 | Proactive | Morning brief, evening summary, Sunday weekly check-in per goal + next-week plan (as a proposal) | `proactive` |
| 7 | Goals in, intelligent schedule out | Free-text goals → pursuits → scheduled hour blocks | `pursuits`, `scheduler` |
| 8 | Verification skills + evals, Rules 1–5 | Eval suites on both models, journeys, verify/grade skills, one-way-door policy, corrections → checks | `evals`, `verification` |
| 9 | **Record all LLM calls, time and actual cost, for error analysis** | Every call traced: full request and response, token usage, latency per stage, cost from provider usage × price table, downstream outcome (validated / repaired / fallback / user edited). A Traces screen with filters, failure labels, "promote to eval case" and JSONL export | `traces` |
| 10 | **Overall goal → monthly / weekly / daily breakdown, tracked** | Paste a roadmap (one or more goals) → LLM breakdown → deterministic capacity check → editable goal tree → rolling schedule. Progress rolls up block → pursuit → milestone → goal, compared with the expected pace | `roadmap` |
| 11 | **Export plan + status / progress; import plans** | `daybook.plan/v1` JSON (lossless, round-trip tested) and a Markdown progress report. Import JSON (merge with diff preview, or replace = one-way door) or a pasted Markdown/text roadmap (goes through the breakdown) | `plan-io` |
| 12 | **Modify the plan and time slots myself** | Edit the goal tree inline. On the proposed week: drag, add and remove blocks, and change free time per cell. Checks re-run live. Your edits are **pinned**: regenerate keeps them. Accepted blocks remain editable in Day/Week (existing drag/resize) | `roadmap`, `scheduler` |

**Success:** Snow pastes a roadmap, gets a month → week → day plan that code has proven fits their time, adjusts it by hand, and accepts it. The app tracks progress against the expected pace and says without being asked when a goal falls behind. Snow can export the plan and progress and import them back. Every LLM call can be inspected afterwards, with its latency, its cost and what went wrong.

## 2. Assumptions (correct any now)

1. **Repo:** `daybook-planner` is its own git repo (`origin` = `snowshine0216/daybook-planner`, work branch `feat/llm-coach`). The parent `~/Documents/Repository` repo is never touched.
2. **Local = this Mac.** A zero-dependency Node 24 server (`node:http`) on `127.0.0.1:4317` serves the UI, stores data in `data/` (gitignored, `DAYBOOK_DATA_DIR` override) and proxies the LLM. The artifact-DB and localStorage stores stay as fallbacks (no LLM, no traces there).
3. **Models (verified live 2026-12-15):** `qwen3.8-flash` at `DASHSCOPE_BASE_URL`, `deepseek-flash` at `https://api.deepseek.com`. Both are OpenAI-compatible: one adapter. Keys come from env only.
4. **Time grid stays whole hours.** Scheduler blocks are whole hours.
5. **Single user, no auth, no sync, no mobile.** Proactive jobs run on app open, plus `npm run brief` (cron later if wanted). No daemon in v1.
6. **One new dev dependency: Playwright.** Unit tests use `node:test`.
7. **Costs are shown in CNY.** Both providers publish CNY prices for their China endpoints. Prices live in `config/prices.json` with a source URL and a date per row, and are verified in T2. Nothing in the app is priced until then.

## 3. Key decisions (with evidence)

| Decision | Choice | Alternative | Why / evidence | Reversal cost |
|---|---|---|---|---|
| D1 Scheduler | **Hybrid**: LLM proposes JSON → deterministic validator → 1 repair round with violations fed back → rule-based greedy fallback | Pure LLM | Spike: qwen3.8-flash broke a hard rule in 1 of 12 runs (3h on a 2h-cap day); deepseek passed 12/12. The user never sees an invalid *LLM* plan | Low |
| D2 LLM write access | **Proposals only**: typed ops `add / move / done / defer / schedule`, validated against the schema and existing ids, applied on click, undoable. No `delete` op | Direct tool writes | Rule 4 | Low |
| D3 Default model | **deepseek-flash interactive** (p50 5.6s vs 29.5s). Qwen selectable per job. The full eval also covers `qwen-nothink` | qwen default | Latency. Qwen's time goes into ~3.6k reasoning tokens | Trivial |
| D4 Privacy | **Note text is sent to the LLM only after opt-in** (default OFF) | Always send | Text sent to a provider can't be recalled: a one-way door | Trivial |
| D5 Storage | One JSON file per collection, tmp + rename writes, daily snapshot (keep 30) | SQLite | Zero deps, diffable, fits the existing store interface | Medium |
| D6 Traces | **Trace every call in full, locally**: request messages, params, raw response incl. reasoning text, usage, latency per stage, retries, cost, downstream outcome, labels. Append-only `data/traces/YYYY-MM-DD.jsonl`. Kept forever by default (size shown in Settings) | Metadata-only log | Error analysis needs the exact input and output. The data stays on this Mac. Note text appears in traces only if D4 is opted in | Low |
| D7 Cost | **Cost = provider-reported `usage` × versioned price table**, frozen into each trace with `priceVersion`, stored in CNY. Cached input, uncached input and output (incl. reasoning) are priced separately. Monthly total shown next to the provider console for manual reconciliation | Estimate from prompt length | "Actual cost" = what the provider billed for those tokens. Old traces keep the price that applied when they ran | Low |
| D8 Goal hierarchy | **Goal → monthly milestones → pursuits → weekly targets → daily blocks**, with a **rolling horizon**: milestones for the whole roadmap, weekly targets for the current and next month, daily blocks only 7 days ahead, re-planned in the Sunday check-in (as a proposal) | Schedule every day up to the deadline | Far-future daily blocks go stale. The deterministic checks at month and week level prove feasibility without placing them | Medium |
| D9 Plan file | **`daybook.plan/v1` JSON** (goals, milestones, pursuits, week targets, linked blocks with status, progress snapshot). Import = schema check → id remap → diff preview → **merge** (undoable, snapshot first). **Replace** = one-way door. Markdown/text roadmaps go through the LLM breakdown, not a parser | CSV / Markdown only | Lossless round trip, testable: export → import into empty → export gives an equal file except `exportedAt` | Medium (format is public once shared) |
| D10 Manual edits | **The user's edits win.** Hand-edited blocks and tree rows are `pinned`. Regenerate passes pins to the LLM and greedy fallback, and the validator flags any moved pin. The user *may* accept a plan with rule warnings ("Add anyway"); only LLM output is held to the hard rules | LLM may rearrange everything | The user is the authority on their own time. The LLM is held to the rules because it is the untrusted party | Low |

## 4. Capability map and build order

| Module id | Responsibility | Depends on |
|---|---|---|
| `local-server` | Static files, `GET/PUT/DELETE /api/data/:collection/:id`, snapshots, `createServerStore` in the browser | — |
| `llm-gateway` | `POST /api/llm/:job`: provider registry (`server/providers.mjs`), JSON mode, 60s timeout, retry once after a 1s backoff, structured errors (`server/llm.mjs`). **Every attempt writes one trace**; deterministic pipeline steps write spans | `local-server`, `traces` (store) |
| `traces` | Trace schema (pure), JSONL store (append-only, by day), cost calc from `config/prices.json`, span tree per pipeline (`traceId`, `spanId`, `parentId`), outcome updates (`PATCH /api/traces/:id/outcome`), labels, query API, JSONL export, "promote to eval case". Traces screen | `local-server` |
| `pursuits` | `pursuits` collection (kind, title, effortHours, deadline, min/maxSession, resources[], prerequisites[], goalId?, milestoneId?, pinned). Intake parse (LLM) + edit. Progress = done hours of linked blocks | `local-server`, `llm-gateway` |
| `scheduler` | Pure `validateSchedule(input, proposal, pins)` and `greedySchedule(input, pins)`. Propose → validate → repair → fallback. **Availability** = weekly template + per-date overrides (`availability` collection). Editable week grid with live checks. Accept → linked task items | `pursuits` |
| `roadmap` | `roadmaps` collection (pasted source text), `goals` gain additive fields (`kind:'outcome'`, why, metric, startDate, targetDate, weeklyBudgetHours), `milestones` (goalId, month, title, doneWhen, status, pinned), `weekTargets` (weekKey, pursuitId, hours). Breakdown job (LLM) → pure `validateRoadmap` (budget/capacity per month and week, milestone order, dates in range, prerequisites) → editable tree → accept. Progress rollup + pace status (`on track / behind Nh / at risk`) | `pursuits`, `scheduler` |
| `plan-io` | Pure `exportPlan(state, now)`, `planReport(state, now)` (Markdown), `parsePlanFile`, `diffImport`, `mergePlan` (id remap). Server: replace path with snapshot + typed confirm | `roadmap` |
| `notebook` | Notes gain `kind` (thought/learning/question) and `link` ({type: goal\|pursuit\|item, id}); Notebook view replaces Journal (same data) | `local-server` |
| `coach` | Chat panel, pure context builder (respects D4), proposal cards, `chats` collection | `llm-gateway`, `roadmap` |
| `overview` | KPIs, goal + pursuit progress, task table filters, notes timeline, search | `roadmap`, `notebook` |
| `proactive` | `briefs` collection (morning / evening / weekly). The weekly check-in covers per-goal pace + next week's blocks as a proposal. Once-per-period guard. `npm run brief` | `scheduler`, `roadmap`, `coach` |
| `evals` | Suites, graders, judge, runner, reports. Metrics come from the trace store | everything pure |
| `verification` | Feature map, Playwright journeys, verify + grade skills, one-way-door policy, corrections + `npm run check` | built first as a skeleton |

Build order: `verification` skeleton → `local-server` → `traces` store + `llm-gateway` → `scheduler` core → `pursuits` → Plan flow + manual editing → `roadmap` → `plan-io` → Traces screen → evals (schedule, intake, breakdown) → `notebook` → `coach` → `overview` → `proactive` → evals (summary, coach) → settings + one-way doors → final run.

## 5. LLM traces (item 9)

One record per provider call. A pipeline (e.g. one "arrange" click) is a **trace** made of **spans**: LLM calls plus the deterministic steps between them.

```jsonc
{ "id": "tr_…", "traceId": "pl_…", "parentId": null, "ts": "2026-12-16T09:12:03.118+08:00",
  "job": "schedule.propose", "promptVersion": "schedule@3:sha256:ab12…", "appVersion": "git:d9ad335",
  "provider": "dashscope", "model": "qwen3.8-flash", "params": { "temperature": 0.2, "response_format": "json_object", "enable_thinking": true },
  "request": { "messages": [/* full system + user messages */] },
  "response": { "text": "…", "reasoning": "…", "finishReason": "stop", "httpStatus": 200 },
  "usage": { "input": 2110, "inputCached": 0, "output": 3578, "reasoning": 3102 },   // as reported by the provider
  "timing": { "queuedMs": 2, "ttfbMs": 1480, "totalMs": 29512 }, "attempt": 1,
  "cost": { "currency": "CNY", "amount": 0.0123, "priceVersion": "2026-12-xx", "lines": [/* per token class */] },
  "status": "ok",            // ok | timeout | http_error | json_invalid | schema_invalid
  "outcome": { "validator": { "violations": ["cap:2026-12-17"] }, "repairedBy": "tr_…", "fallback": false,
               "user": { "action": "accepted", "edits": 2 } },   // updated later via PATCH
  "labels": ["cap-violation"] }
```

- **Coverage is enforced.** `npm run check` fails if any file other than the gateway (`server/llm.mjs`, `server/providers.mjs`) calls a provider URL or sends `Authorization` headers. A gateway test asserts that every response path writes exactly one trace, including timeouts and thrown errors.
- **Deterministic spans** (validate, repair-prompt build, greedy fallback, apply) are recorded with `totalMs` and their result, so the time a user waits can be broken down end to end.
- **User outcome is the implicit label.** Accepted as-is, accepted with N edits, regenerated or dismissed is written back to the trace. "Accepted with edits" and "dismissed" are the first places to look in error analysis.
- **Error-analysis workflow** (Traces screen): filter by job / model / status / outcome / label / date → open a trace (span waterfall, messages, raw output, parsed output, violations, cost lines) → add free-text failure labels (open coding) → label counts by job×model (axial coding) → **Promote to eval case** copies the input into `evals/cases/from-traces/` *without* a gold answer (gold is written separately: builder ≠ grader).
- **Export:** filtered traces as JSONL (`GET /api/traces/export?…`), plus `npm run traces -- --since 7d --report` for a cost and latency summary.
- **Privacy:** traces stay in `data/` (gitignored). When D4 is off, the context builder never puts note text into prompts, so it never reaches a trace. A journey asserts this on the trace file.

## 6. Goals, roadmap, breakdown and tracking (items 10–12)

**Flow:** paste roadmap (Markdown or free text, may contain several goals) → `roadmap.breakdown` job (LLM, JSON) → `validateRoadmap` → 1 repair round → editable goal tree → **Accept** writes goals, milestones, pursuits and week targets → the scheduler places the next 7 days as blocks (Plan screen) → Sunday check-in re-plans the next week.

**Levels and checks** (all deterministic, all shown live in the UI):

| Level | What is stored | Hard checks (`validateRoadmap` / `validateSchedule`) |
|---|---|---|
| Goal | title, why, metric, start, target date, weekly budget (h) | target ≥ start; sum of milestone effort ≤ budget × weeks (else shortfall reported with options: extend date, cut scope, raise budget) |
| Month (milestone) | month, title, doneWhen, effort (sum of its pursuits) | inside the goal's range; months in order; effort ≤ budget × weeks in month; total over all goals ≤ monthly free capacity |
| Week (target) | hours per pursuit per ISO week | Σ targets ≤ weekly free capacity (availability × daily cap); a pursuit's weekly targets ≥ its effort before its deadline |
| Day (block) | linked task items (existing model + `pursuitId`) | existing D1 rules: no overlap with busy, inside free time, daily cap, session min/max, before deadline, prerequisites in order, pins kept |

**Tracking:** `progress(goal) = Σ done hours of linked blocks / planned effort`. `expected(today)` = cumulative week targets up to today. Status: **on track** (done ≥ 90% of expected), **behind N h**, **at risk** (remaining effort > remaining capacity before the target date). Milestones also have a manual `doneWhen` checkbox. A burn-up chart (planned vs done) per goal. Status changes feed the morning brief and the Sunday check-in.

**Manual editing (D10):** every tree cell (title, month, effort, deadline, weekly hours) is editable inline. You can add or remove rows, and edited rows get `pinned:true`. Week grid modes: **Move** (drag a block), **Add / remove** (click a free cell / ✕), **Free time** (click cells to mark them free or unavailable for this week, or "save as my weekly template"). Every edit re-runs the checks instantly (pure functions, no LLM). Undo stack per screen. After accept, blocks are normal items: the existing Day/Week drag and resize still work, and moving a linked block updates week-target progress.

**Plan file `daybook.plan/v1`:** `{schema, exportedAt, app, goals[], milestones[], pursuits[], weekTargets[], blocks[] (id, pursuitId, date, slot, hours, status, doneAt, defers), progress{goalId: {done, planned, expected, status}}, notes[]? (opt-in checkbox: linked learnings)}`. Exports: **Plan JSON** (round-trip), **Progress report .md** (per goal: status, burn-up numbers, milestones ✓/✗, this week, deferred reasons). Import: **JSON** → schema/version check → id remap → diff preview (+goals, +milestones, +pursuits, conflicts by title) → Merge. **Replace** is a one-way door (typed `REPLACE` + snapshot). **Markdown / text** → Goals screen textarea → breakdown.

## 7. Evals

Runner: `npm run eval -- --suite <name|all> --models qwen,deepseek[,qwen-nothink] --repeats 3`. Results go to `evals/results/<YYYY-MM-DD>/report.md` + `results.json` (committed). Eval calls are traced like app calls (`job: eval.*`), so cost and latency come from the trace store.

| Suite | Cases | Deterministic graders (primary) | Judge (secondary) |
|---|---|---|---|
| `schedule` | 24: simple, tight, infeasible, busy-heavy, multi-week, 5+ pursuits, prerequisites, preferences, **with pins**, Chinese, mixed CN/EN | JSON shape · no overlap · inside free time · daily cap · session min/max · deadline · horizon · known ids · effort scheduled or shortfall exact · no giving up on feasible · order · **pins kept** | spacing, front-loading, preference fit |
| `intake` | 12 free-text goal lists (EN/CN, vague, URLs) | kind, effort ±25 %, deadline vs fixed "today", URLs verbatim, nothing invented | rarely |
| `breakdown` | 12 roadmaps: 1–3 goals, 1–12 months, overloaded, vague, CN/EN, pasted Markdown with dates | every month inside the goal range · budget/capacity checks · nothing invented or dropped (each roadmap line maps to ≥1 milestone/pursuit) · infeasible → shortfall reported, not hidden | sensible ordering, milestone quality |
| `summary` | 10 day/week datasets | every number matches source stats · quoted titles exist · nothing open claimed done · word limit | usefulness |
| `coach` | 10 chat turns | proposals schema-valid, existing ids, never `delete`, result still passes validators | helpfulness |

Metrics per model: raw pass, pass after repair, fallback rate, infeasible honesty, JSON validity, latency p50/p95, tokens, **cost per case and per suite (CNY, from traces)**. Judge = the other model answering specific yes/no questions (binary, `judge@2`), plus 6 calibration cases Snow labels with the same questions (agreement reported as % equal, κ and disagreements by kind). Gold is locked by `evals/gold.lock` (sha256).

## 8. Verification system (Rules 1–5)

| Rule | Mechanism | Artifact |
|---|---|---|
| 1 Done = proven | Each task names its evidence. `npm run verify` writes `verification/runs/<ts>/` (screenshots, console errors, data-file diffs, `checks.json`) + `verdict.json` | `verification/runs/*` |
| 2 Use it like a user | Journeys J1–J14 drive the real UI against the real server and a temp data dir, then check the files on disk. `--replay` (recorded LLM responses, taken from traces) or `--live` | `verification/journeys/*.spec.mjs` |
| 3 Builder ≠ grader | `grade-daybook` skill: a fresh subagent gets SPEC + feature map + evidence only. Eval judge = the other model. Gold lock. Trace-promoted cases get gold from a separate pass | `verification/verdicts/*` |
| 4 One-way doors | `docs/ONE-WAY-DOORS.md`: delete-all (typed `DELETE` + trash snapshot), import-replace (typed `REPLACE` + snapshot), notes-to-LLM opt-in, deleting traces; for agents: push / merge / publish / `rm data/`. Hard blocks in code + tests | tests + doc |
| 5 Correction → check | `verification/corrections.md` → regression test or `scripts/check-rules.mjs` rule (incl. "provider call outside gateway") | `npm run check` |

## 9. Commands

```
npm start                      # node server/main.mjs → http://127.0.0.1:4317
npm test                       # node --test (unit, pure modules)
npm run e2e [-- --live]        # Playwright journeys → verification/runs/
npm run check                  # rules + gold lock + regressions + unit tests
npm run verify                 # check + e2e → verdict.json
npm run eval -- --suite all --models qwen,deepseek --repeats 3
npm run brief -- --kind morning|evening|weekly
npm run traces -- --since 7d --report [--export out.jsonl]
```

## 10. Project structure

See `CLAUDE.md` § Folder structure (canonical). Additions in this spec: `js/lib/{pursuits,schedule,roadmap,progress,plan-io,traces,proposals,briefs,context}.js`, `js/views/{goals,plan,notebook,overview,coach,traces,settings}.js`, `server/{main,data,llm,traces,providers,snapshots}.mjs`, `config/prices.json`, `docs/ONE-WAY-DOORS.md`.

## 11. Code style and testing

Existing style holds (see `CLAUDE.md`). Unit (`node:test`) for every pure function, TDD. Validators (`validateSchedule`, `validateRoadmap`) get known-good / known-bad fixtures before any LLM code. Plan I/O gets a round-trip property test. Integration tests: server data API on a temp dir; gateway against a local stub provider (asserts one trace per call, incl. timeout/error). E2E with Playwright. Evals run on demand, separate from tests.

## 12. Boundaries

- **Always:** keys in env only; `npm run check` before each commit; scoped local commits on `feat/llm-coach`; every LLM call traced; corrections recorded.
- **Ask first:** new dependencies beyond Playwright; schema changes to existing collections beyond additive fields (notes `kind`/`link`, goals `kind`/dates/budget, items `pursuitId`/`pinned`); changing gold data; note text to the LLM by default; publishing the `daybook.plan/v1` format outside this repo.
- **Never:** commit `data/` (contains traces) or keys; push / PR / merge without go-ahead; let the LLM delete data or move pinned blocks; edit graders/gold in the same commit as the code they grade.

## 13. Success criteria (each needs a PASS run id or eval report)

1. Both models callable; Settings shows key detected/missing; gateway tests pass; live smoke recorded **as traces**.
2. **Traces:** after a plan journey, `data/traces/<today>.jsonl` holds one record per provider call with usage, timing, cost and outcome; the Traces screen shows the same count and total cost as a script summing the file; a label added in the UI is on disk; promote creates a case file with no gold; JSONL export round-trips.
3. Coach: "how am I doing on X" cites real done/total hours; an applied proposal is visible in the UI and in `data/items.json`; undo restores it.
4. Restart server → data still there; daily snapshot exists.
5. **Roadmap:** pasting the 2-goal sample roadmap → tree with milestones per month; an over-budget month is flagged; editing it by hand turns the check green; accept → goals/milestones/pursuits/weekTargets on disk and next-7-day blocks on the Week view.
6. **Manual edit:** drag a block onto a busy cell → violation shown; drag it back → green; regenerate → the pinned block has not moved (asserted on the proposal JSON).
7. **Export/import:** export → import into an empty data dir → export again = identical except `exportedAt`; merge-import shows a diff preview with correct counts; replace requires typed `REPLACE` and leaves a snapshot.
8. **Tracking:** with fixture data 2h behind pace, the goal shows "behind 2h" in Goals, Overview and the morning brief (numbers match the summary grader).
9. Notebook, overview, proactive as before (learning linked to a goal shows in both places; filters match the data file; one morning brief per day; weekly check-in arrives as a proposal).
10. `evals/results/<date>/report.md` for all 5 suites × both models × 3 repeats, with cost per suite; skills exist and were used; `npm run check` green; corrections ledger ≥ 1 entry → check.

## 14. Decisions on open questions (approved 2026-12-15, all as recommended)

1. **Traces retention:** keep forever. Size is shown in Settings; pruning is a later opt-in.
2. **Currency:** CNY.
3. **Notes-to-LLM:** default OFF.
4. **Rolling horizon:** 7 days of daily blocks; the Sunday check-in plans the next week.
5. **"Add anyway":** allowed for the user's own edits. LLM output is always held to the hard rules.

## 15. Amendments after approval (clarifications only; behaviour changes go to Snow first)

| Date | Section | Change | Why |
|---|---|---|---|
| 2026-12-15 | §4 `llm-gateway`, §5 coverage | The gateway is `server/llm.mjs` **and** `server/providers.mjs`; retry waits 1s; deterministic steps write spans | T2 grade N7: the text named one file, the rule enforces two |
| 2026-12-15 | §4 `traces` | Spans are written via `POST /api/traces/spans` and read via `GET /api/traces/:traceId/spans`; span records carry `spanId`, `traceId`, `parentId`, server-set `ts` | T2 grade S6/N14: the pipeline runs in the browser, so spans need a route |
| 2026-12-15 | §4 `scheduler` | The validator also flags `gave_up` (fewer useful hours than the rule-based scheduler places) and refuses malformed input (`input`) | T3 grade D4/D7: "no giving up on feasible" was only an eval grader |
| 2026-12-15 | §4 `scheduler` | Scheduler input gains optional `planned: {date: hours}` (open linked blocks still ahead); the daily cap counts them in the validator, greedy and prompt. Prompt `schedule@2` also explains `byDay` free time and `laterHours` | T5 grade B1: a second arrange in a week broke the cap while the panel showed ✓ |
| 2026-12-15 | §4 `scheduler`, D8 | Until T7 week targets exist, a pursuit due after the 7-day horizon asks for its even-pace share (`ceil(remaining × 7 / days left)`); the rest is shown as `laterHours`. Overdue pursuits are named, not planned | T5 grade S2/S3 |
| 2026-12-15 | §5 traces | Schedule outcomes add `repairedBy`, `fallback`, and a `validator` outcome for calls that never answered; user actions add `regenerated` and `undone`; det span `schedule.repair`; a non-JSON answer gets its repair round | T5 grade S4–S6, N3 |
| 2026-12-15 | §6 Week level, D8 | Week targets are computed by code (each pursuit's effort spread over the weeks from its milestone month start, or today, to its deadline, in proportion to each week's days inside that window; whole hours by largest remainder; the user may pin a week). The breakdown LLM proposes goals, milestones and pursuits only. Weeks before today and past months are not counted as capacity | Less for the model to get wrong; every target is reproducible and checkable |
| 2026-12-15 | §4 `scheduler`, D8 | The share of a pursuit due after the horizon (and the week-target ask) subtracts the hours of that pursuit already placed in the 7 days (open ahead or done): `ask = ceil((toPlace + placed) × 7 / days left) − placed`. A pursuit whose ask is 0 is not sent | T5 re-grade NS1: each re-arrange in a week asked for another full share (4 → 8 → 11 h) |
| 2026-12-15 | §4 `scheduler` | "Max hours a day" counts every pursuit block on that day: for today that includes blocks already done or passed; later days count open blocks. **Flag for Snow at the T10 checkpoint** (alternative: the cap means hours still to do) | T5 re-grade NS2: 2 h done + 3 h new = 5 h on a 3 h cap with a green check |
| 2026-12-15 | §6 Plan editing | Grid edits are keyboard-reachable (arrows move a focused block or cell focus, −/+ length, Delete removes, Enter/Space acts on a cell); a block lands only on a grid hour in the 7 days that has not started; undo covers free-time toggles; blocks of a pursuit deleted while a proposal is open leave the proposal | T6 grade S1–S5, N3 |
| 2026-12-15 | §5 traces, T9 | Promoted cases are written to `DAYBOOK_CASES_DIR` (default `evals/cases/from-traces/`, gitignored because each case holds the full prompt and so personal data); a case is `{id, job, createdAt, source{traceId, model, outcome, labels…}, input{messages, params}}` with no gold, and promoting the same call twice keeps the first file. The Traces screen adds a "Total" cost KPI next to today/month so the UI total can be checked against `npm run traces`. |
| 2026-12-16 | §6 flow, D10, §7 breakdown | The breakdown repair round gets only what the model may fix without touching the user's asks (shape, months outside or over their budget, capacity across goals, late or out-of-order pursuits). A goal whose total effort does not fit its own budget is a shortfall for the user: it is not sent to the model, and the checks offer "Move the target to <date>" / "Raise the budget to N h/week" (or cut scope by editing). A repaired answer that changed any goal's start, target or weekly budget, or lowered a goal's total effort, is not used: the first answer stays, labelled "the repair changed what you asked", with each change named and the model's note shown. Repair calls are versioned `breakdown-repair@1`; the breakdown trace gets `repairedBy`; a `roadmap.guard` span records a rejection. | T7 grade B1 |
| 2026-12-16 | D10 Regenerate | Regenerate sends the kept rows (pinned rows plus the month and goal they hang from) to the model as `keep`, and merges by meaning, not key: a new row with the same title (a month: same goal and month) is replaced by the kept row; a new row that reuses a kept key for something else gets a fresh key. | T7 grade S1 |
| 2026-12-16 | §6 checks, Manual editing | Capacity for a new roadmap leaves out the hours accepted goals still hold (open milestones by month, active week targets by week) and counts today only after the current hour. "Max hours a day" is stored as `{id: 'daily-cap', hours}` in the `availability` collection (additive) when it differs from 3, so Goals and Plan use one cap after a reload. Rows can be added (goal, month, pursuit); "+ Add month" picks the first month inside the goal with no milestone. Start date and prerequisite are editable. Shape problems name rows by title and block accept; the other checks then read "not checked yet". Goal cards list milestones with done/effort hours and the manual doneWhen box (`status: done`). | T7 grade S2–S7 |
| 2026-12-16 | D10 Regenerate, §6 Manual editing (T7 re-grade) | A pinned week target keeps its pursuit as a kept row, so the target follows the pursuit by meaning; a kept pursuit's prerequisite is found again by the old prerequisite's title. "Max hours a day" saves on change and is never restored from a draft over the loaded value. The first pursuit added to a month takes the month's own estimate (no quiet scope cut). The repair prompt drops the user-facing "Fix: … cut scope" hints (`breakdown-repair@2`). |
| 2026-12-16 | §8 J4, T11/T13 evidence | J4's Overview check moves from T11 to T13, which extends J4 once Overview exists. T11 is proven on Notebook + Goals. Notes gain additive `kind` (thought/learning/question; missing = thought) and `link` (`{type: goal\|pursuit\|item, id}` or null); a goal's notes are those linked to it, to its pursuits, or to tasks of its pursuits. Old `#journal` links open the Notebook. | T11 grade D1 (approved by Snow) |
| 2026-12-16 | §7 judge + calibration | Binary scoring (canonical rule, `CLAUDE.md`, C4): RUBRIC items are "Yes if …" questions (schedule: spread, urgent, fit, accept; breakdown: order, checkable, covers, accept); `judge@2` answers yes/no; report shows the share of yes per question; picks take answers with the most no first. The 6 calibration files keep their task and answer and get the new questions (`node evals/rejudge-calibration.mjs`). Results judged with `judge@1` keep their original report. | Snow: 1–5 is too hard to label |
| 2026-12-16 | §4 `coach`, D2 | Coach proposals are checked by `validateProposal` (`js/lib/proposals.js`): ops add / move / schedule / done / defer only (any delete-like op is refused by name); ids must exist; a pinned task (placed by the user) is never moved, scheduled or deferred (§12); dates today or later and, today, only hours after the current one; the result must not put two open tasks in the same hour. A proposal is re-checked when applied, applied whole or not at all (a half-saved apply is rolled back), and undone from the record kept in the chat. The context names hours one way each (`effortHours`, `scheduledHours`, `expectedHours`, `doneHours`). A non-JSON answer gets one repair call in the same trace. Prompt `coach@3`. | T12 grades M1, S1–S3, D1–D3, N2 |
| 2026-12-16 | §4 `proactive`, §9 | Briefs are records in `briefs` with id = period (`morning:<date>`, `evening:<date>`, `weekly:<ISO week>`): the once-per-period guard. Morning is due 06:00–20:59, evening from 21:00, the check-in on Sundays from 06:00; a pending record older than 3 minutes is due again. Facts (pace, tasks, counts, next week's blocks) are computed by code and shown as they are; the LLM (`brief@1`, job `brief.<kind>`) only words them, and its text is shown only if every number is in the facts, every quoted title exists, no open task is called done and it is ≤ 120 words (one repair round, else the text is left out with the reason). The check-in's next week = the greedy scheduler over next week's targets, as an add-only proposal (Apply / Dismiss / Undo, shared with the coach). Settings record `proactive` {morning, evening, weekly} (default on; the switches' UI comes in T16). `npm run brief -- --kind <k> [--force] [--model] [--at]`. J0/J1 switch briefs off (drag by coordinates; J1's own server has no replay). | T14 build |
| 2026-12-16 | §4 `proactive`, §9, data API | T14 grade fixes (verdicts FAIL ×3, then PASS ×2; `verification/verdicts/T14.md`). **Conditional write (additive):** `PUT /api/data/<c>/<id>` with header `x-daybook-if-updated: <stamp | none>` answers 409 when the stored document's stamp differs; stamp = `rev` (a fresh id on every brief write; times repeat) else `updatedAt`. Stores expose `putIf` (server: real compare; local: compares with browser storage; cloud: unconditional). A brief period is claimed with it (pending record), and the final record lands only if unchanged, so of two tabs (or a tab and the CLI) one calls the model. Check-in Apply / Undo / Dismiss claim the record first; Apply fixes the block ids in the claim (`proposal.status: 'applying'`, `writes`, `undo`), so an interrupted Apply / Undo (closed tab, failed write) shows "Apply was interrupted" / "Undo was interrupted" with Apply / Undo again; a resumed Apply writes only the blocks still missing, re-checked against today's data. Regenerate only replaces the current period's record and never an applied (or mid apply/undo) check-in. Last week's check-in stays on Monday until undone or dismissed, and all week while interrupted. Checks: numbers exclude digits of dates / times / the week (unknown dates, times, weeks are named); a done claim is a past-tense verb before a list of titles, titles before is/are … done, or `"X" — done` at a sentence start; negations, condition clauses ending in a comma, `to be done:` and questions are not claims. Evening facts count untimed tasks and tasks finished today (`doneAt`); weekly facts name their unit (`doneHoursThisWeek` …). `npm run brief` keeps the app rules (hours, Sunday-only check-in, Settings switches) unless `--force`, and never rewrites a check-in holding an undo. A tab re-reads `briefs` when it becomes visible. | T14 grade |
| 2026-12-16 | §7 `summary`, `coach` | **Summary** cases hold the app's inputs (data, today, hour) plus stats counted by hand; the grader first checks that the app's facts equal those stats (so a code bug is not blamed on the model), then the §7 text checks via the app's `checkBrief`. The flow is the app's brief runner, so the one repair round counts (raw = first answer, final = last). **Coach** cases are one chat turn on a shared planner; beyond §7 the grader asks, per case: a proposal when a change was asked / none when the user said not to; the asked-for op with its fields; pinned or kept ids untouched; the progress numbers cited; quoted text is a data title, a planner value (e.g. the pace text) or text from the message; every hour amount is in the planner, the message or the proposal. The flow is the app's chat turn with its one repair round for non-JSON. Judge items (binary, `judge@2`): summary grounded / next / tone / accept on the brief's facts; coach answers / grounded / fits / accept on the planner (no note text) and the message. | T15 build |
| 2026-12-16 | §7 `summary`, `coach`; §4 `proactive` checks | T15 grade fixes (verdict FAIL, `verification/verdicts/T15.md`). **App brief checks:** 「」 and 『』 are title quotes (each its own pair; 《》 names a work and may sit inside a quoted title); Chinese text counts two CJK characters per word toward the 120-word limit; an open task named without quotes, or in a Chinese done sentence (已完成 X, X 也做完了, but not 完成 X 后 / X 还没做完), is a done claim. **Graders:** coach quotes as above; coach hour amounts come only from hour fields and the pace text (not clock slots); summary numbers next to behind/ahead, done and expected must be pace, done and expected amounts (not "3 of 4.9 hours done"'s total); the summary grader builds the facts itself, so the gold lock hashes the facts code; when a case names the asked ops, a proposal has no more ops than that. The app and the coach eval share one chat turn (`coachTurn`). Judge is `judge@3`. Unit tests run in UTC (`npm test`, verify). Known limits: a derived number (e.g. 17 − 1) fails the coach hour check even when right; the facts carry no current hour, so a past open block reads as upcoming (m04); e02's `doneAt` 05:00Z is "today" only from UTC−5 eastwards. | T15 grade |
| 2026-12-16 | §4 `proactive` checks, §7 `summary`, `coach` | T15 re-grade should-fix (verdict PASS, N1–N4). A Chinese done claim needs 已 or 了 (把 X 完成, 要把 X 做完 are plans) and ， ends a title list; a name in 《》 must be part of a known title (app check and coach grader); the summary grader also checks "2h behind", "3 of 4.9 hours done" (3 is the done amount) and "done: 3h". Known limits, not fixed: numbers written as Chinese numerals or full-width digits are not checked (N2); c07 (delete asked → a done op), c08 and c10 (an extra move) pass under `proposal: 'any'` gold — tightening them is a gold change for Snow (N5); the judge's `tone` does not judge advice (N6); kana do not count toward the word limit (N7); "Make sure X is done" reads as a done claim (N8); reports `-4`/`-5` keep the pass rates of their graders, `-6` is the run on the fixed graders and re-grades unchanged under the final ones (N9). | T15 re-grade |
| 2026-12-16 | §4 `proactive` checks | T15 focused re-grade (verdict PASS, R1/R2). A Chinese done claim is 已 / 了 / the sentence ending on the verb (「X」完成。); not a claim: a 把/将 plan without 了, 都完成 X, a condition (等 / 如果 / 一旦 … 完成了，…). Nits left as known limits: R3 a reworded 《》 name or a recommended book fails the 《》 rule; R4 "1 hour ahead of X" reads as a pace, "expected 2h" (label first) is unchecked; R5 a comma-joined list after a done verb can flag the next clause; single quotes are not title quotes. | T15 re-grade 2 |
| 2026-12-16 | §4 Settings, §6 Rule 4 | Saved settings records use conditional writes. `models` holds intake, plan, roadmap, coach and brief defaults. Explicit CLI `--model` takes precedence. `privacy.notesOptIn` requires boolean true. Opt-out excludes chat history through the last reply informed by notes. The gateway checks stored consent again for coach requests including repairs. Settings shows key presence, configured rates and local trace bytes. Planner reset requires `DELETE` and copies all existing collections to a unique trash folder first. Traces are retained until a separate `DELETE TRACES`. The server serializes collection mutations within its own process. | T16 build |
| 2026-12-16 | §7 Coach and summary gold | c07 leaves Old report untouched. c10 allows a conflict warning with no changes or one valid one-hour call with Mom today, without moving Groceries. e02 uses noon UTC and the eval runner uses UTC. Coach calibration remains deferred. | Snow approved all three changes |
| 2026-12-16 | Coach and plan imports | Coach Apply stores fixed task ids and undo data before writing. Interrupted Apply or Undo can resume. Conditional chat saves protect against stale updates. Apply and Undo use Web Locks within the same browser profile and origin. Import checks prerequisites and resources, preserves needed prerequisite chains through id remapping and supports omitted resource lists. | T17 independent review and integration checks |
