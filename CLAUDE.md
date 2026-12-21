# CLAUDE.md — Daybook Planner

Canonical agent instructions for this repo. `AGENTS.md` only points here: edit this file, never duplicate rules there.

## Session start

1. Read `FACTS.md` (environment, model ids, key *names*). Never ask for anything recorded there.
2. Read the newest file in `docs/handoffs/` if that folder has one. If it is empty, read legacy `HANDOFF.md` if present. That file is the resume point.
3. The active spec is `docs/SPEC.md` and its task list is `tasks/plan.md`. Check the spec's `Status:` line: a DRAFT spec authorizes nothing beyond docs and prototypes.

## What this is

Daybook is a local-first, single-user day/week/month planner and journal. It is growing into an LLM planning coach: goals and roadmaps → monthly/weekly/daily plans, a scheduler validated by code, a notebook, proactive briefs, and a trace of every LLM call. Today it is vanilla ES modules with no build step, served as static files. A zero-dependency Node 24 server arrives in T1.

## Folder structure (where things go)

```
daybook-planner/
  CLAUDE.md          canonical agent instructions (this file)
  AGENTS.md          pointer to CLAUDE.md for Codex/other agents; no content of its own
  FACTS.md           environment facts: paths, model ids, env var NAMES (never values)
  docs/handoffs/     session handoffs, `YYYY-MM-DDTHHMMSS-<slug>.md` (`~/.agents/templates/handoff-template.md`)
  HANDOFF.md         legacy resume file; read only when `docs/handoffs/` is empty
  README.md          human intro
  docs/              specs, design notes, decision records
    SPEC.md          the current spec (one spec per feature; later specs: docs/spec-<feature>.md)
    decisions/       ADRs, NNNN-<slug>.md (created on the first ADR)
  tasks/             task lists, one per spec
    plan.md          tasks for docs/SPEC.md (T0..Tn, acceptance criteria and evidence per task)
  prototype/         throwaway: UI mocks (prototype/ui) and spikes (prototype/spike). The app never imports from here
  index.html css/ js/  the app
    js/lib/          pure logic only (no DOM, no fetch, no Date.now: pass `now` in). Shared by browser, server and evals
    js/io/           browser I/O (store, drag, resize)
    js/app/          wiring: actions, events, render, dialogs
    js/views/        functions that return HTML strings
  server/            (T1+) Node I/O shell: static files, data API, LLM gateway, traces
  config/            (T2+) checked-in config, e.g. prices.json (model price table with source + date)
  evals/             suites, gold (locked), graders, judge, runner, results/<date>/
  verification/      feature-map.md, journeys/, runs/, verdicts/, corrections.md
  tests/             mirrors sources: js/lib/x.js → tests/lib/x.test.mjs; tests/regressions/
  scripts/           repo tooling, e.g. check-rules.mjs
  .claude/skills/    project skills (verify-daybook, grade-daybook)
  data/              runtime data, GITIGNORED: collections *.json, traces/*.jsonl, snapshots/, trash/
```

Placement rules:
- Specs, design notes and ADRs go in `docs/`. Task lists go in `tasks/`. Never put a spec or a task list at the repo root.
- Nothing under `prototype/` is production code. Port ideas into the app, never import from it.
- New pure logic goes in `js/lib/<feature>.js`. Group by feature, not by layer, once a feature has more than 2 files.
- Never commit anything under `data/`. It holds personal data and full LLM traces.

## Commands

The `npm` scripts arrive in T0, so until then the app is static only (`open index.html`, or any static server).
Planned (see `docs/SPEC.md` §7): `npm start` · `npm test` · `npm run check` · `npm run verify` · `npm run e2e` · `npm run eval -- --suite all` · `npm run brief -- --kind morning`.
Node: `source ~/.nvm/nvm.sh` first (v24.14.1).

## Code rules

- Functional core, imperative shell. `js/lib` is pure, and I/O lives only in `js/io`, `js/app` and `server/`.
- Immutable data: `const`, no argument mutation, and spread / `map` / `filter` / `reduce` instead of `push` / `splice`. No classes, no module-level mutable state.
- Modules < 200 lines, functions < 20 lines, nesting ≤ 3, early returns.
- Respect the existing model: whole-hour `slot` (0–23) and `hours` (1–12, never past midnight, `clampHours`); day grid 06–22; categories work/growth/health/life; `defers[]` carries reasons.
- **Every LLM call goes through the server gateway**, which writes a trace (request, response, usage, latency, cost, outcome). No direct provider `fetch` anywhere else; `npm run check` will enforce this.
- The LLM never writes data directly. It only produces proposals that the user applies, and `delete` is never an LLM op.
- TDD: a failing test first for every logic change. Validators get known-good and known-bad fixtures before any LLM code.
- Scoring is binary. Every rubric item, for an LLM judge or for a human label, is one specific yes/no question ("Yes if …") about something observable in the answer, plus an overall "would you accept it as is". No 1–5 or other scales. Agreement is reported as % equal, Cohen's κ and each kind of disagreement. (Snow, 2026-12-16; check C4)

## Process

- Route work through `using-agent-skills`. Substantive work goes through spec (`docs/`) → tasks (`tasks/`) → approval → `incremental-implementation` + `test-driven-development`.
- Run both skills automatically with `npm run gate -- <task>` on a clean implementation commit. The command runs verify-daybook, requests a fresh read-only grade-daybook review and checks completion before and after the signed grade commit. Use `npm run hooks` in a new clone. Never bypass these checks, sign by hand, approve deployments or merge on the owner's behalf. See docs/verification-gate.md.
- Done = proven: a task closes only with the evidence named in `tasks/plan.md` and a PASS verdict from a grader that did not build it (Snow's Rules 1–5, `docs/SPEC.md` §6).
- Every correction from Snow gets a row in `verification/corrections.md` and becomes a deterministic check.
- Branch: `feat/llm-coach`. Make scoped local commits once the spec is approved. `origin` exists (`snowshine0216/daybook-planner`); no push, PR or merge without an explicit go-ahead. `gh` account: `snowshine0216`.
- End each phase reply with `Next: <exact command or action>`.

## Boundaries

- Ask first: a new dependency (Playwright is the only one approved in the draft), schema changes to existing collections beyond additive fields, changes to eval gold data, sending note text to an LLM by default.
- Never: commit `data/` or keys; write key values into any file or CLI arg (Snow fills the gitignored `.env` from `.env.example` herself; agents only read it through the npm scripts); edit graders or gold in the same commit as the code they grade; touch the parent `~/Documents/Repository` repo.
