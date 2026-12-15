# Spec: Daybook — local LLM coach, scheduler and notebook

Status: **DRAFT, awaiting approval** · Date: 2026-12-15 · Prototype: `prototype/ui/index.html` (screenshots in `prototype/ui/shots/`) · Spike: `prototype/spike/`

## 1. Objective

Daybook is a personal day/week/month planner and journal (vanilla ES modules, no build step, today stores data in the Claude artifact DB or localStorage). It becomes a **local-first planning coach** for one user (Snow):

| # | Request | Capability | Module |
|---|---|---|---|
| 1 | Integrated with an LLM | Local LLM gateway for `qwen3.8-flash` (DashScope) and `deepseek-flash` (DeepSeek-V4.1-Flash), keys server-side only | `llm-gateway` |
| 2 | LLM helps with tasks and tracks progress | Coach chat over tasks, pursuits and progress; changes only through approved proposals | `coach` |
| 3 | Data saved locally | JSON files on disk via a local server, atomic writes, daily snapshots | `local-server` |
| 4 | Write down thoughts and learnings | Notebook: thought / learning / question, linked to a pursuit or task | `notebook` |
| 5 | Oversee all tasks and notes | Overview: KPIs, pursuit progress, filterable task table, notes timeline, global search | `overview` |
| 6 | Proactive | Morning brief, evening day summary, Sunday next-week plan (as a proposal) | `proactive` |
| 7 | Input goals, get an intelligent schedule | Free-text intake → pursuits (book/skill/course/video + effort, deadline, links) → scheduled blocks | `pursuits`, `scheduler` |
| 8 | Verification skills + evals, Rules 1–5 | Eval suites on both models, feature map + E2E journeys, verify/grade skills, one-way-door policy, corrections → checks | `evals`, `verification` |

**Success:** Snow can type "read X by Tuesday, learn Y, watch Z", get a schedule that is proven valid by code, and accept it. The app summarizes each day and plans ahead without being asked. Everything lives on disk, and each model's quality is measured, not asserted.

## 2. Assumptions (correct any now)

1. **"This planner app" = `daybook-planner/`.** Today it is untracked inside the parent `Repository` git repo (StarCards, `main`). I'll `git init` it as its own repo on branch `feat/llm-coach`; the parent repo is not touched.
2. **Local = this Mac.** A zero-dependency Node 24 server (`node:http`) on `127.0.0.1:4317` serves the UI, stores data in `daybook-planner/data/` (gitignored, override with `DAYBOOK_DATA_DIR`) and proxies the LLM. The Claude-artifact and localStorage store paths stay as fallbacks; nothing is removed.
3. **Models (verified live on 2026-12-15 via `/models` + JSON-mode call):** `qwen3.8-flash` at `DASHSCOPE_BASE_URL` (`DASHSCOPE_API_KEY`), `deepseek-flash` at `https://api.deepseek.com` (`DEEPSEEK_API_KEY`). Both are OpenAI-compatible, so one adapter serves both. Keys are read from env (`~/.zshrc`), never written to repo files.
4. **Time grid stays whole hours** (the existing `slot`/`hours` model). Scheduler blocks are whole hours.
5. **Single user, no auth, no sync, no mobile.** Proactive jobs run when the app is opened, plus a CLI (`npm run brief`) you can put in cron yourself later. No background daemon in v1.
6. **New dev dependency: Playwright** (E2E journeys, screenshots). This is the only dependency. Unit tests use `node:test`.

## 3. Key decisions (with evidence)

| Decision | Choice | Alternative | Why / evidence | Reversal cost |
|---|---|---|---|---|
| D1 Scheduler | **Hybrid**: LLM proposes JSON → deterministic validator → 1 repair round with violations fed back → rule-based greedy fallback | Pure LLM placement | Spike: qwen3.8-flash broke a hard constraint 1/12 (3h on a 2h-cap day); deepseek 12/12. On easy cases, raw LLM output is still wrong ~8% of the time for one model. Users must never see an invalid plan. | Low |
| D2 LLM write access | **Proposals only**: typed ops `add | move | done | defer | schedule`. Validated against the schema and existing ids. Applied only on click, then undoable. `delete` is not an LLM op. | LLM tools write directly | Rule 4: keep the LLM on the two-way-door side | Low |
| D3 Default model | **deepseek-flash for interactive use** (p50 5.6s vs 29.5s in the spike), qwen selectable per job. Final default decided by the full eval. | qwen default | Latency. Qwen's latency comes from reasoning (~3.6k tokens), so the full eval also tests qwen with `enable_thinking:false`. | Trivial |
| D4 Privacy | **Notes/journal text is NOT sent to the LLM unless you opt in** (Settings). Without it the LLM sees tasks, pursuits and counts only. | Always send | Text sent to DashScope/DeepSeek can't be recalled: a one-way door | Trivial |
| D5 Storage | One JSON file per collection, write tmp + rename, daily snapshot in `data/snapshots/` (keep 30) | SQLite | Zero deps, diffable, matches the existing `subscribe/put/remove` store interface | Medium |

## 4. Capability map and build order

| Module id | Responsibility | Depends on |
|---|---|---|
| `local-server` | Static files, `GET/PUT/DELETE /api/data/:collection/:id`, snapshots, `createServerStore` adapter in browser | — |
| `llm-gateway` | `POST /api/llm/:job` with provider registry, JSON mode, timeout, retry-once, call log (`data/llm-log.jsonl`: model, job, ms, tokens, ok, *no note text*) | `local-server` |
| `pursuits` | `pursuits` collection (kind, title, effortHours, doneHours, deadline, min/maxSession, resources[], status); intake parse (LLM) + edit; progress = done hours of linked blocks | `local-server`, `llm-gateway` |
| `scheduler` | Pure `validateSchedule`, `greedySchedule`; LLM propose → validate → repair → fallback; accept → creates linked task items | `pursuits` |
| `notebook` | Notes gain `kind` (thought/learning/question) and `link` ({type, id}); Notebook view replaces Journal tab (same data, migrated in place) | `local-server` |
| `coach` | Chat panel; context builder (pure); proposal cards; conversation stored in `chats` | `llm-gateway`, `pursuits` |
| `overview` | Overview tab: KPIs, pursuit progress + at-risk, task table filters, notes timeline, search (extends existing `recall`) | `pursuits`, `notebook` |
| `proactive` | `briefs` collection (morning/evening/weekly); on-open triggers; `npm run brief -- --kind morning`; weekly plan arrives as a scheduler proposal | `scheduler`, `coach` |
| `evals` | Suites, graders, judge, runner, reports | `scheduler`, `pursuits`, `proactive`, `coach` (pure parts) |
| `verification` | Feature map, Playwright journeys, verify + grade skills, one-way-door policy, corrections ledger + `npm run check` | everything (built first as a skeleton, grows per task) |

Build order: `verification` skeleton → `local-server` → `llm-gateway` → `pursuits` → `scheduler` → `evals` (schedule + intake) → `notebook` → `coach` → `overview` → `proactive` → `evals` (summary + coach) → final full eval run.

## 5. Evals (item 8 + "eval results on both models")

Runner: `npm run eval -- --suite <name|all> --models qwen,deepseek[,qwen-nothink] --repeats 3`. Output goes to `evals/results/<YYYY-MM-DD>/report.md` + `results.json` (committed), with per-case raw outputs.

| Suite | Cases | Deterministic graders (primary, pass/fail) | Judge (secondary) |
|---|---|---|---|
| `schedule` | 24: simple, tight, infeasible (must report shortfall), busy-heavy, multi-week horizon, 5+ pursuits, prerequisites (ch.1 before ch.2), stated preferences ("mornings"), Chinese, mixed CN/EN | JSON shape · no overlap · inside availability · daily cap · session min/max · before deadline · in horizon · no unknown ids · effort fully scheduled or shortfall reported exactly · no "giving up" on feasible cases · order respected | Spacing, front-loading, preference fit, rubric 1–5 |
| `intake` | 12 free-text goal lists (EN/CN, vague, with URLs) | kind, effort ±25 %, deadline resolved vs fixed "today", URLs preserved verbatim, no invented items | Rarely needed |
| `summary` | 10 day/week datasets | **Every number in the text matches source stats** · every quoted title exists · nothing open claimed done · word limit | Usefulness, tone |
| `coach` | 10 chat turns with planner state | Proposals schema-valid, reference existing ids, never `delete`, resulting state still passes `validateSchedule` | Helpfulness |

Metrics per model: raw pass rate, pass after repair, fallback rate, infeasible honesty, JSON validity, latency p50/p95, tokens, estimated cost. Judge = **the other model** (qwen judges deepseek and vice versa) plus a calibration set of 6 cases you label once; judge–human agreement is reported. Gold files are locked by `evals/gold.lock` (sha256). `npm run check` fails if gold changes without the lock being regenerated, so a builder can't quietly edit the answer key.

## 6. Verification system (Rules 1–5)

| Rule | Mechanism | Artifact |
|---|---|---|
| 1 Done = proven | Every task in `tasks/plan.md` names its evidence. `npm run verify` writes `verification/runs/<ts>/` (screenshots per journey step, console errors, data-file diffs, `checks.json`) and a PASS/FAIL `verdict.json`. No task is closed without a PASS run id. | `verification/runs/*` |
| 2 Use it like a user | `verification/feature-map.md` lists journeys J1–J10 with steps and observable outcomes. Playwright scripts drive the real UI against the real server and a temp data dir. They check the data file on disk afterwards, not just the DOM. LLM mode: `--replay` (recorded responses, deterministic) or `--live` (real models). Skill `.claude/skills/verify-daybook/` runs the journeys, then an exploratory Chrome pass, and saves any new path as a journey. | `verification/journeys/*.spec.mjs` |
| 3 Builder ≠ grader | Skill `.claude/skills/grade-daybook/`: a fresh subagent gets only SPEC + feature map + evidence dir (no builder notes or diff narrative) and writes `verification/verdicts/<task>.md`. Eval judge = different model from the one under test. Gold lock (above). | `verification/verdicts/*` |
| 4 One-way doors | `ONE-WAY-DOORS.md`: delete-all (typed `DELETE` + snapshot to `data/trash/`), import-replace (diff preview + snapshot), notes-to-LLM opt-in, and for agents: git push / merge / publish / `rm data/`. Hard blocks in code, plus tests proving them: server rejects bulk delete without confirm token; proposal schema rejects `delete`. Everything else relies on automated checks. | tests + doc |
| 5 Correction → check | `verification/corrections.md` ledger (date · mistake · check id). Each correction becomes a regression test in `tests/regressions/` or a rule in `scripts/check-rules.mjs` (e.g. module >200 lines, function >20 lines, excuse comments like `/should never happen|just in case|defensive/i`, `console.log` in `lib/`). `npm run check` runs all of them. | `npm run check` |

## 7. Commands

```
npm start                      # node server/main.mjs → http://127.0.0.1:4317
npm test                       # node --test (unit, pure modules)
npm run e2e [-- --live]        # Playwright journeys, screenshots → verification/runs/
npm run check                  # rules + gold lock + regressions + unit tests
npm run verify                 # check + e2e → verdict.json (Rule 1 gate)
npm run eval -- --suite all --models qwen,deepseek --repeats 3
npm run brief -- --kind morning|evening|weekly
```

## 8. Project structure

```
daybook-planner/
  index.html, css/, js/           existing app (views/lib/io/app); new views: plan, notebook, overview, coach, settings
  js/lib/{pursuits,schedule,proposals,briefs,context}.js   pure logic shared by browser + server + evals
  server/{main,data,llm,providers,snapshots}.mjs           I/O shell
  evals/{suites/,gold/,graders/,judge.mjs,run.mjs,results/}
  verification/{feature-map.md,journeys/,runs/,verdicts/,corrections.md}
  tests/  (mirror sources: js/lib/schedule.js → tests/lib/schedule.test.mjs; tests/regressions/)
  scripts/check-rules.mjs
  .claude/skills/{verify-daybook,grade-daybook}/SKILL.md
  data/ (gitignored)  ONE-WAY-DOORS.md  SPEC.md  tasks/plan.md  prototype/
```

## 9. Code style

Existing style holds: pure functions in `js/lib`, I/O only in `io/` and `server/`, immutable updates, modules < 200 lines, functions < 20 lines, ES modules, no classes. Example of the target shape:

```js
// js/lib/schedule.js — pure
export const validateSchedule = (input, proposal) => [
  ...overlapViolations(input, proposal.blocks),
  ...capViolations(input, proposal.blocks),
  ...deadlineViolations(input, proposal.blocks),
];
```

## 10. Testing strategy

- Unit (`node:test`): every `js/lib` and `server` pure function, TDD red→green. The scheduler validator gets known-good and known-bad fixtures written **before** any LLM code.
- Integration: server data API against a temp dir; LLM gateway against a local stub HTTP server (no network).
- E2E (Playwright): journeys J1–J10, replay mode in `verify`, live mode on demand.
- Evals: separate from tests. Run on demand. Results committed.

## 11. Boundaries

- **Always:** keep keys in env only; run `npm run check` before each commit; scoped local commits on `feat/llm-coach`; record every correction in the ledger.
- **Ask first:** any new dependency beyond Playwright; changing data schema of existing collections beyond the additive `kind`/`link` note fields; changing gold eval data; enabling notes-to-LLM by default.
- **Never:** commit `data/` or keys; push, open PRs or merge without your go-ahead; let the LLM delete data; edit graders/gold in the same commit as the code they grade.

## 12. Success criteria (each needs a PASS run id or eval report)

1. Both models callable from the app; Settings shows key detected/missing; gateway integration test passes; live smoke recorded.
2. J-coach: ask "how am I doing on X" → answer cites real done/total hours; a coach proposal applied → change visible in UI **and** in `data/items.json`; undo restores.
3. Restart server → all data still there (journey reloads after restart); a daily snapshot file exists.
4. J-notebook: save a learning linked to a pursuit → shows in Notebook and in the pursuit's row in Overview.
5. J-overview: filters and search return items verified against the data file.
6. Opening the app after 06:00 with no brief → morning brief generated once (not twice on reload); evening summary passes the `summary` number-faithfulness grader; Sunday weekly plan arrives as a proposal.
7. J-plan: free text → pursuits table → arrange → all hard-constraint checks green → accept → blocks on the Week view and on disk.
8. `evals/results/<date>/report.md` exists for all 4 suites × both models × 3 repeats; `verify-daybook` and `grade-daybook` skills exist and were used to close tasks; `npm run check` green; corrections ledger has ≥1 entry → check.

## 13. Open questions

1. OK to `git init` `daybook-planner` as its own repo? (Recommended. Alternative: a branch in the parent repo, which currently has unrelated deletions staged in its working tree.)
2. Do you want a GitHub remote (`snowshine0216/daybook-planner`, private) at release time? Default: none until you ask.
3. Notes-to-LLM opt-in: OK as default OFF?
