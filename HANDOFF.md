# Handoff — Daybook LLM coach (2026-12-15, session 2)

## Active work

- **Goal and accepted scope:** turn `daybook-planner/` into a local-first planning coach. Spec v2 (`docs/SPEC.md`) adds four things on top of v1: every LLM call traced with time and actual cost (for error analysis); goal/roadmap → monthly/weekly/daily breakdown with tracking; plan + progress export and import; manual editing of the plan and time slots. **Spec v2 and the task list are still DRAFT, not yet approved.**
- **Spec / tasks:** `docs/SPEC.md` (moved from the repo root), `tasks/plan.md` (T0–T17). Agent instructions: `CLAUDE.md` (canonical, incl. folder structure); `AGENTS.md` = pointer only; env facts in `FACTS.md`.
- **Branch / commit:** own repo, branch `feat/llm-coach` (local commit with this session's docs + prototype). `origin` = `snowshine0216/daybook-planner`. Nothing pushed.
- **Worktrees:** none.

## Evidence and decisions

| What | Command / artifact | Result |
|---|---|---|
| Prototype v2 interactions | `node prototype/ui/check.mjs $PWD/prototype/ui/index.html` (CDP, headless Chrome) | 22/22 PASS: live checks, add/remove, free-time toggle, drag onto busy flagged, "Add anyway", regenerate keeps pins, Jan over-budget → edit → green + pinned, week targets derive from month, export carries edits, import preview counts/conflicts, REPLACE gate, merge + undo, bad schema rejected, trace KPIs = row sums, labels, filters, no page errors. Weak spot: the plan-undo assertion checks a tag, not the grid |
| Screenshots | `prototype/ui/shots/*.png` (12, deep links `#today #goals #goals-week #goals-day #plan #plan-edit #plan-free #notebook #overview #traces #settings #evals`) | Goals, Goals-week, Plan-edit, Traces, Settings inspected visually |
| Spike (session 1) | `prototype/spike/results.json` | deepseek 12/12 p50 5.6s; qwen 11/12 p50 29.5s (cap violation) |

New proposed decisions (spec §3): **D6** full local traces (JSONL by day, kept forever by default); **D7** cost = provider usage × versioned price table, frozen per trace, CNY; **D8** goal → month → pursuit → week target → day block, rolling horizon (7 days of blocks); **D9** `daybook.plan/v1` JSON with merge (undoable) / replace (typed REPLACE); **D10** user edits are pinned and win. Only LLM output is held to the hard rules, and the user can "Add anyway".

Known gaps:
- **Prices not verified.** The prototype uses placeholder prices that are clearly labelled. T2 fills `config/prices.json` from the provider pricing pages, with source URL and date.
- The spike covers only easy cases. The breakdown suite (12 roadmaps) is new and untested.
- Qwen latency (30–65s) is still a UX risk.
- 6 calibration cases need Snow's labels (in T10).

## Resume

- **Exact next action:** Snow reviews `prototype/ui/index.html` (open in Chrome; tabs Goals, Plan, Traces are new) + `docs/SPEC.md` §1, §3 (D6–D10), §5, §6, §14 + `tasks/plan.md`, then answers "agree" or corrections, plus the 5 open questions in §14.
- After approval: T0 on `feat/llm-coach` (`package.json`, check-rules incl. provider-call-outside-gateway, verification skeleton), then T1 → T17 in order. Checkpoints after T3, T10, T17.
- Env: see `FACTS.md` (key names only). Node: `source ~/.nvm/nvm.sh`.
