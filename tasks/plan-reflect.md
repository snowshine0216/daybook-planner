# Daybook Reflect · delivery plan

**APPROVED (Snow: "agree")** · [Experience, Chinese prompts and scope](../docs/spec-reflect.md) · 2026-12-18 · Base `7ec921b` on `snowshine0216/fangtooth`

## Decision requested

Review the Reflect scope, order and evidence together. A separate [global proposal](#global-enforcement-proposal) would carry this discipline to future projects. It can proceed independently of Reflect. The first usable milestone is **check a task → write one observation → choose a change → see it tomorrow**. The second adds more ways to think and a longer view of what worked. The user chooses when to write and what to try. All new questions work without an AI provider.

## Existing behavior and proposed contracts

| Area | Current code | Proposed change |
|---|---|---|
| Completion | [Cards](../js/views/card.js) call [toggle](../js/app/actions.js). [toggleDone](../js/lib/model.js) flips status and doneAt. | Keep the transition. After confirmed manual completion show a separate editor outside the timeline grid. Store optional `item.completion` with accomplished and unfinished text. Preserve task notes, times and progress. Edit by task ID. Exclude the field at the [plan export boundary](../js/lib/plan-io.js) before enabling writes. |
| Review | [Period keys](../js/lib/dates.js), [review records](../js/lib/reviews.js) and [existing form](../js/views/review.js) already support one entry per day, ISO week or month. | Add optional sections to the same record. Keep wins, blockers, focus and AI summary separate. Store daily event, grid, experiment and prior-day response, or period lessons. Patch only the edited section. No mirrored Notebook note. Keep an optional task ID and handle missing links. |
| Dates | [Statistics](../js/lib/stats.js) count by scheduled date. | Keep those figures. Separately list summaries for tasks still done by local completion date, including late and Inbox completions. Fall back to scheduled date for missing legacy timestamps and label the fallback. Never count a summary as another completion. |
| Continuity | [Day](../js/views/day.js) and [review model](../js/app/render.js) share the selected date. | Use calendar arithmetic from that date. One experiment per source day. Tomorrow's check references yesterday's saved action. Store a snapshot on response so later edits cannot rewrite what was tried. Only show today's Day cue for today's due action. Backdated entries never generate late reminders. |
| Writing safety | [Draft preservation](../js/io/preserve.js) restores matching controls on repaint. [Review save](../js/app/events.js) currently reads three fields. | Keep explicit Save. Key dirty drafts by task or period, template and field across repaints and switches. Guard leaving with unsaved text. Show Saved only after acknowledgement. On error or stale write keep text, show retry or compare with latest, and never overwrite silently. Use existing conditional writes where supported. |
| Privacy | [Legacy summary](../js/lib/coach.js) reads Quick answers. [Coach](../js/lib/context.js) can receive opted-in Notebook text. | Keep new fields outside both paths, planner prompts, briefs and traces. Preserve existing sharing behavior for legacy content. No automatic copying to titles, task notes, deferrals or Quick. A plan export is not a backup of personal writing. |

## Proposed tasks and evidence

Each row lists likely production files or directories. Pair each logic change with a failing test first in the mirrored test suite. Use isolated fixtures, fixed dates and offline replay. Rows are ordered within each milestone. The task IDs below are proposed. Start R0 before any feature code. Build the deep checks alongside the slices below, with a failing control first. R11 consolidates the browser evidence.

| ID | Task and acceptance | Likely touch points | Proof |
|---|---|---|---|
| R0 | [ ] Register REFLECT and its approved outcomes before coding. Declare the required stages and exact test, mutation and journey IDs. | [Canonical registry](plan.md), [feature map](../verification/feature-map.md), verification recipes, gate tests | An empty REFLECT registry, missing required check or reduced check set must block closure. Keep legacy task handling intact. |
| R1 | [ ] Protect the new fields before saving them. Validate optional text and section shapes, reject malformed nested values, read old records unchanged. | `server/collections.mjs`, `server/document-shapes.mjs`, `js/lib/plan-io.js`, `plan-io-check.js` | Valid and invalid storage fixtures. A unique private sentence is absent from plan JSON, Markdown and all AI payload fixtures. Existing public plan fields still round-trip. |
| R2 | [ ] Complete a task and immediately offer the two fields. Save, skip, edit later or clear. Keep the editor independent of grid dimensions. | `js/app/actions.js`, `events.js`, new completion view, `index.html`, `css/cards.css` | Check Day, Week and Inbox, rapid checks of two tasks, read-only, failed status and failed summary writes. Reload and inspect the right item on disk. |
| R3 | [ ] Show the saved result in task details and Review. Reopening preserves it. Duplicates, pasted copies and new occurrences begin empty. | `js/app/dialogs.js`, `render.js`, `js/lib/completion.js`, `js/views/review-parts.js` | Scheduled yesterday and finished today appears under today's summaries once. Exercise reopen, re-complete, deletion and recurrence with unchanged progress rules. |

**Checkpoint A** — Verify task identity, privacy and progress with focused tests and the existing Overview, plan file and recurring task journeys (J6, J13, J15). Fix data-loss failures before adding more writing.

| ID | Task and acceptance | Likely touch points | Proof |
|---|---|---|---|
| R4 | [ ] Open Reflect from Capture, Day and Review, retain Quick and save one dated short reflection with or without task context. | `index.html`, `js/views/day.js`, `review.js`, `js/app/events.js`, `render.js` | Open from a historical date, type Chinese, switch modes and save. Existing entries and unsent capture text survive. Check J18. |
| R5 | [ ] Protect edits during asynchronous repaints, date changes and conflicts. Keep separately saved sections intact. | `js/app/actions.js`, new review actions, `js/io/preserve.js`, `js/lib/reviews.js` | Simulate slow load, a failed write and a stale second tab. Retry retains the draft. Saving Quick or an AI summary preserves Reflect and vice versa. |
| R6 | [ ] Carry one chosen action to the following day, check its outcome and preserve the original action alongside the response. | New `js/lib/practice.js`, `js/app/render.js`, review actions, Day and Reflect views | Advance a fixed local clock over midnight and year-end. Check no action, opt-in, all three responses, changed prior text and a missed day. No new task or brief required. |

**Checkpoint B** — Play the worked example end to end with briefs off, then reload. The first written action and its response must be recoverable. Completing another task without writing remains one click.

| ID | Task and acceptance | Likely touch points | Proof |
|---|---|---|---|
| R7 | [ ] Expand the four deeper stages. Cycle one Chinese tip at a time in context. Collapse without losing answers. | New prompt bank and Reflect view, review actions, `css/review.css` | Cover the prompt groups in the proposal, keyboard navigation, partial saves and switching tips. No canned text reaches stored answers. |
| R8 | [ ] Save any subset of nine cells. Customize a standard and reuse the layout explicitly. Preserve past headings, answers and the shared next action. | New grid model and view, review actions, `js/lib/reviews.js`, `css/review.css` | Verify all nine default topics, blank cells, a renamed standard and a new day. Persist the optional default in planner settings and snapshot each saved grid’s labels. Reopen the earlier date and compare labels. |
| R9 | [ ] Build Week and Month evidence lists and guided lessons. Show a previous method and link back to the relevant entry. | New period evidence selector and view, `js/app/render.js`, review actions, `js/views/review.js` | Hand-count fixtures cross an ISO year and a month boundary. Group attempts by the day they were due and label responses by date. Include overlapping weeks as dated links only. Keep missing answers distinct from “没试”. |

**Checkpoint C** — Compare saved day, week and month documents after switching templates, including the same date viewed three ways. A journal with no linked tasks must work.

| ID | Task and acceptance | Likely touch points | Proof |
|---|---|---|---|
| R10 | [ ] Recall finds user-entered completion text, answers and lessons. New hits open the matching period and section. Keep existing hit navigation. | `js/lib/notes.js`, `js/views/review.js`, `js/app/events.js` | Search a distinctive Chinese phrase per mode and a tip-only phrase. Verify correct snippet and destination, no duplicate grid hit and unchanged J18. |
| R11 | [ ] Record real desktop and mobile flows from completion through later review. Test privacy with both Notebook consent states. | Proposed J19 and J20 in `verification/journeys/`, privacy regression tests, journey recipes | Check disk, captured requests, replay traces and downloads with unique fixture text. Interact by keyboard, exercise long Chinese input, verify focus and inspect screenshots at 1440px and 390px. |
| R12 | [ ] Reconcile R0 against executed checks, run full verification and obtain independent grading. | `tasks/plan.md` registry, `verification/feature-map.md`, skill index, acceptance checks, handoff | Bind each approved criterion to executed evidence. Require a clean revision with all mapped journeys and a matching independent PASS. |

## Verification required for Reflect

### Seven stages

The shared operating contract and `~/.agents/scripts/trust-loop/report.mjs` name these seven stages. Report all seven, including gaps and failed attempts. Daybook's existing D1–D7 are separate technical controls. Its five runner steps (rules, typecheck, unit, mutate, e2e) can supply evidence for several stages without running the same test twice.

| Stage | For this change | Evidence and decision |
|---|---|---|
| quick | During each slice | `npm run check:fast` and focused red/green tests. Record failure reasons. A fast run cannot close a task. |
| full | Required for local acceptance | Clean, unfiltered `npm run verify` through the gate. Require all five steps, every mapped journey, executed corrections and an independent grade for this candidate. |
| deep | Required for local acceptance | The seeded suites, bounded models, integration controls and mutation witnesses below must all execute. A generic passing unit log cannot prove this. |
| replay | Required for local acceptance | Offline provider fixtures, both Notebook consent states, deterministic regression inputs, browser checks and trace inspection. Require positive evidence the replay path ran. |
| live | Outside this local scope | No provider spend. If later authorized, report the actual run and cost separately. |
| hosted | Pending separate publication authority | Require actual remote job results for the exact revision before claiming hosted success. |
| release | Pending explicit owner action | Record release identity and post-release checks only if released. A local grade or PR does not establish release. |

The local result requires full, deep and replay plus independent PASS. Keep quick visible as iteration evidence. Mark absent evidence UNPROVEN, explicitly excluded work SKIPPED with the reason, and outstanding external work PENDING. A failed required check blocks acceptance. Preserve the history when retrying.

### Required tests and stopping conditions

Register each outcome separately in `tasks/plan.md` after approval. Use existing evidence types (`rules`, `typecheck`, `unit`, `mutate`, `e2e`, `gate`) and check exact execution identities within them. The IDs below are planning references. The approved registry owns the final list.

| ID | When | Pass only if |
|---|---|---|
| V1 | R0, R12 · D1 | The accepted check inventory matches the run and the grade. Delete a required property test result, skip a model, substitute another journey, duplicate a result or present a stale commit and confirm every control is rejected. |
| V2 | R1, R4–R9 · D2, D6 | Pure transition functions take explicit dates and inputs. Rules and no-emit type checks pass. Legacy records load. Attempting to store wrong field types, invalid dates or an unknown outcome fails without a partial write. |
| V3 | R2–R3 · D3 | Fuzz done, skip, edit, clear, reopen, re-complete, duplicate, paste, recur and delete. Compare with a separate per-occurrence reference after each step. No cross-task text, double progress or implicit follow-up task. |
| V4 | R4–R10 · D3 | Fuzz partial saves, switches, grid customization and reload. Only the intended field or section changes. Chinese, emoji, combining marks, line breaks, quotes and HTML-like text round-trip as plain text. Test empty, boundary and oversized input. Reject invalid values visibly without truncating saved text. |
| V5 | R6, R9 · D3 | Compare reminders and period membership with independent calendar fixtures across leap day, month end, ISO year end and daylight-saving transitions. Cover UTC, Singapore and a DST zone. No early, duplicate or overdue cue, invented answer or retroactive change to a response. |
| V6 | R2–R6 · D4 | Exhaust the bounded models below, find the planted counterexamples and reproduce the important races against the real temporary store. |
| V7 | R1, R8, R11 · D2, D5 | Save a distinct synthetic marker per private field and confirm it on disk. Inspect Coach, legacy summary, scheduler, briefs, repair requests, trace records and both plan export formats with sharing off and on. Verify each tested route received a public control value and zero private values. |
| V8 | R2–R11 · D5 | J19 covers manual completion through next-day response. J20 covers grid, period lessons, Recall, reload and privacy. Both use real browser controls at 1440px and 390px. Verify keyboard focus, Chinese composition, overflow and failed-save recovery. Preserve J6, J9, J13, J15 and J18. |
| V9 | R1–R11 · D7 | Each targeted mutation fails its intended assertion and the same tests pass unmodified. Crashes, timeouts, skipped witnesses, surviving mutants and unrelated failures cannot count as kills. |
| V10 | R12 · D1, D7 | Full logs, exact named checks, browser artifacts and independent signed grade agree on task, run and candidate. Missing evidence blocks completion. No self-grading. |

**Reproducible fuzzing.** Use the existing Node test runner and seeded generators. Propose at least 400 cases per V3–V5 suite with 1–30 operations for sequence cases. Include named boundary fixtures regardless of seed. Record seed, bounds, case count and covered operations. Fail on zero cases or missing operation coverage. Retain the shortest reproducible failing sequence found, a replay command and a sanitized regression fixture. Keep the reference independent of production transition and date helpers.

**Bounded verification.** Use small finite models like the existing [writer model](../docs/writer-contract.md). Explore every reachable state and enabled transition within each bound, deduplicating equivalent states. Check invariants after every step and compare observable results to the implementation. Report states, transitions, depth, assumptions, explored conflicts and shortest counterexample. A cutoff before the declared bound is UNPROVEN.

| Model | Proposed finite scope | Invariant and negative control |
|---|---|---|
| Completion | Two task occurrences, empty/A/B text, open/done, up to six steps | Acknowledged edits stay on the correct occurrence. Reopen preserves the last text and copies start empty. A version keyed by series instead of task must fail. |
| Reflection saves | Two tabs, two sections, one period, two distinct edits, read/edit/submit/acknowledge/conflict/retry, up to eight steps | A stale write cannot silently replace an acknowledged edit. A failed draft remains recoverable. Blind last-writer-wins must produce a lost-update trace. |
| Practice | Three consecutive dates, two action wordings, no answer or one of three outcomes, up to six steps | One due date per chosen action, no implicit rollover and immutable response wording. A one-day offset or lookup of the latest wording must fail. |

Replay stale saves and delayed acknowledgements with two actual tabs on the Node store, including two writes in the same clock tick, HTTP 409, failed save and restart. Use a fresh revision per write. Verify fallback capabilities separately and disclose weaker guarantees. The finite model cannot establish correctness for all interleavings.

**Mutation targets.** Add focused witnesses to [the mutation catalog](../scripts/mutants.mjs) as each slice lands. Include inherited completion text, dropped sibling section, bypassed revision check, shifted reminder, unanswered treated as tried, private text in export and omitted deep evidence. Record control and mutant results separately.

### Commands and evidence after approval

1. With Node 24 (`source ~/.nvm/nvm.sh`), use `npm run check:fast` during iteration, `npm run mutate` for focused mutation review and `npm run check` before scoped commits. Use temporary storage, synthetic records, fixed clocks and offline replay.
2. Use the Playwright skill and inspect screenshots under `output/playwright/reflect/`. Run `E2E_LIVE=0 npm run e2e -- --grep 'J19|J20'` once registered. Focused browser runs cannot close the work.
3. Run `E2E_LIVE=0 npm run gate -- REFLECT` on the clean candidate. Inspect `verification/runs/<runId>/`, including exact test results, model counts, mutation witnesses, replay assertions, screenshots and verdict. Confirm `npm run complete -- REFLECT <runId>` after the independent grade. No new dependencies, gold edits or external publication.

## Global enforcement proposal

**Goal.** Give an ordinary task in Claude, Codex or Antigravity without naming a skill, test strategy or command. The agent should select the relevant skills, run the permitted checks at the right time and produce evidence. A project gate must catch omissions even if the client misses a trigger. This is a proposal for review. No global settings have changed.

### One shared policy and three client entry points

Keep `~/.agents/OPERATING-CONTRACT.md` as the single source for verification rules. Enhance the installer-managed blocks in the three existing regular files. Put the same short routing instruction in each, preserving client-specific instructions and file modes. Update the block generator in `~/.agents/scripts/trust-loop/install.mjs` so rerunning the installer preserves the change.

| Entry point | Current state | Proposed action |
|---|---|---|
| Claude · `~/.claude/CLAUDE.md` | Imports the contract with `@~/.agents/OPERATING-CONTRACT.md` and already directs tasks to `using-agent-skills` | Keep the import. Make automatic selection, execution and rechecking explicit. |
| Codex · `~/.codex/AGENTS.md` | Points to the contract and has its own frontend, verification and permission rules | Keep those rules. Direct the client to read the shared route and use available global and project skills. |
| Antigravity · `~/.gemini/GEMINI.md` | Points to the contract. Actual skill discovery is unproven. | Include the same startup instruction. Test discovery and command execution in the actual client before claiming support. |

Proposed wording for the managed blocks

> At task intake, route through `using-agent-skills` and the shared operating contract. Select relevant skills and checks without waiting for the user to name them. Reassess when scope changes, a correction arrives or the diff introduces new risks. Run authorized checks as work proceeds and before claiming completion. Respect planning-only requests, explicit skill restrictions and stricter project permissions. Report missing evidence.

**Symlink decision.** Keep links for shared skill directories where supported. Daybook already links its two project skills from `.agents/skills/` to `.claude/skills/`. Do not replace the instruction files with symlinks to Claude. In two disposable homes the current installer rejected both proposed file links as unsafe targets. Replacing Codex's file would also discard its separate rules. The real home dry-run proposed no changes.

### Automatic invocation without reminders

Make the shared routing logic available through `using-agent-skills` and a deterministic project runner. The client handles intent and skill selection. The runner uses the accepted task, project capabilities and changed paths to select and **execute** the required checks. Invoke it at the workflow boundaries below. Validate client-specific automatic triggers in disposable environments before relying on them. If a trigger is unavailable, retain the native gate and report the gap in automatic invocation for that client.

| Trigger | Automatic behavior | Observable proof |
|---|---|---|
| New project or missing verification setup | Discover project instructions, runners and registries. Select `bootstrap-trust-loop` for dry-run and diagnosis when gaps are found. Preserve any existing QA system. | Detection report names the gap. No scaffolding in review-only mode. A healthy project gets no duplicate files. |
| Feature request, design change or new risk | Route to spec and planning skills. Resolve the seven stage decisions from task intent. Recheck against actual changes before closure. | A plain request to save a private journal entry produces privacy and persistence checks. A plan-only request stops before app implementation. |
| Approved code change or bug | Select incremental implementation and TDD, plus debugging for bugs. Run focused tests, then the relevant property, model, mutation or replay checks from G2. | Capture commands, actual exit status, executed test names and artifacts. A list of suggested commands cannot pass. |
| UI or browser behavior | Select frontend design when applicable, Playwright and the existing project verification skill. | Verify desktop and mobile with actual interactions and inspected evidence. A backend-only change avoids unnecessary focused browser runs while preserving the full project suite. |
| User corrects an observed defect | Automatically route the specific correction to a regression check and validate its red/green evidence and ledger binding. Do not treat a clarification or preference as a defect. | A plain correction triggers a focused failing case. A question about behavior triggers explanation or investigation. Neither starts a repository-wide rewrite. |
| Ready to close approved work | Run the native verification and independent grading path once. In Daybook, use `npm run gate -- <task>` on the registered clean candidate under existing authority. | Observe the matching verification run and fresh grade. An omitted check blocks closure even if the client reported success. No automatic push or release. |

**Explicit-only skills.** The installed `correct`, `create-verification-skill` and `maintain-verification-skill` each disable implicit invocation in their source and generated Codex policy. Keep the broad manual commands restricted. As part of G1, separate the bounded, automatic correction check from the broad `correct` audit. Both should use the same validation logic in `correct-check.mjs`. Expose the narrow workflow through an automatically selectable skill and the native gate. Do not edit generated policy files by hand or report a manual skill as invoked. Missing manual setup stays visible.

**Acceptance test for automatic behavior.** Use fresh sessions with plain-language tasks that omit all skill and command names. Cover a plan-only request, a UI change, concurrent saves, a correction, a clarification and a documentation edit. For each client record actual skill selection and command execution separately. Verify the expected checks ran and unrelated or unauthorized actions did not. Repeat with a required check deliberately removed to prove the gate detects the omission. A successful prompt asking the client to read a file only proves discovery. Keep untested client and scenario pairs UNPROVEN.

### Findings from the planning audit

- Bootstrap dry-run identified the existing Node runners and the canonical [feature map](../verification/feature-map.md), [correction ledger](../verification/corrections.md) and [criteria registry](plan.md). It proposed zero new files. Doctor reported zero issues. No installation is needed for Daybook.
- The shared contract already names all seven stages. The existing G08 test in `~/.agents/tests/trust-loop/evidence.test.mjs` shows that a policy requiring only full accepts valid full evidence. Declaring deep as required blocks the same submission without deep proof. The missing step is to decide and enforce applicability before results arrive.
- Codex, Claude and Antigravity point at the contract in static inspection. Runtime discovery remains UNPROVEN. No live client was launched. The existing shared checkout contains unrelated changes. Preserve them and use an isolated, owned branch for future work.
- Daybook's [gate policy](../scripts/gate-policy.mjs) specifically rejects an empty TRUST registry. The [criterion reader](../scripts/gate-git.mjs) loads criteria from `tasks/plan.md`. A draft in this file alone cannot enforce REFLECT. Require that task's registered inventory before grading and verify the expected named checks, including non-correction tests.

### Proposed shared work, independently reviewable

| ID | Change after approval | Acceptance control |
|---|---|---|
| G1 | [ ] Implement the managed startup blocks, shared skill routing and bounded correction path above. Generate stage decisions, risks, mandatory check IDs and exclusions from the shared policy before implementation. | Verify installer backup, idempotence, rollback and preserved client rules. A fixture missing a stage decision fails validation. A documentation-only plan can exclude irrelevant runtime checks. |
| G2 | [ ] Derive minimum coverage from the accepted scope. Require property tests for variable input or data transformations, bounded models for consequential state transitions, retries or concurrent writes, targeted mutations for critical invariants, replay for external integrations and real browser tests for UI changes. | Apply to a fresh Reflect-like fixture without any reminder in the prompt. Removing deep, replay or a mandatory witness must fail. A simple text edit must not trigger paid calls or meaningless test suites. |
| G3 | [ ] Validate accepted policy independently of submitted results in the shared report and correction tools. Bind each required stage to typed, hashed artifacts for the same clean candidate and run. Keep project-specific checks and independent grading. | Reject undeclared reductions, quick evidence presented as full, stale hashes, false booleans, omitted cases and invalid exceptions. A missing reviewer leaves independent acceptance UNPROVEN. Changing reported requirements cannot weaken the accepted set. |
| G4 | [ ] Wire automatic check execution into native project workflows. Teach bootstrap and doctor to detect whether the gate consumes the policy. Provide a portable adapter or pinned project copy for clean CI machines. Pilot with Daybook. | Test existing and fresh Node, Python and generic fixtures. Prove idempotence and no parallel ledger. Verify actual runner invocation and reject incomplete submissions locally and in CI-equivalent checks. |
| G5 | [ ] Verify with `node --test tests/trust-loop/*.test.mjs` in the shared checkout and the Daybook gate in its own checkout. Check client discovery separately only under existing authority and budget. | Retain good, broken, stale and omitted-check controls, exact candidate evidence, and fresh read-only review. Keep runtime and hosted results separate until observed. Roll back the scoped adapter and shared change independently if compatibility fails. |

**Permission boundary.** Required evidence never authorizes spending, changing account settings, installing global Git hooks, publishing, merging or releasing. If a required stage lacks authority or a runner, report the gap and withhold that claim. Never downgrade a required stage to optional after it fails. Use the existing shared operating contract as the instruction source, with machine checks at project entry and completion. No new universal hook is proposed.

### Where `correct` applies

Use the correction workflow for recurring verification defects. The new Reflect feature itself has no demonstrated history of broken implementations. The [existing ledger](../verification/corrections.md) does show two recurring classes.

| Evidence | Highest effective safeguard | Proof required before closing |
|---|---|---|
| C10, C11 and C22 — criteria or checks could disappear or be credited without execution | Architecture. Establish expected IDs once from accepted policy and validate exact coverage at the gate. Checking only submitted rows cannot detect omissions. | Replay the historical missing-row and unexecuted-rule cases. Remove a required Reflect model or replay witness while leaving other logs green. Show rejection, then a complete passing control. |
| C15 and C23 — unrelated failures or invalid status values counted as valid evidence | Typed result validation plus execution tests. A schema can reject malformed answers but cannot prove the intended assertion ran. | Replay an unrelated mutant failure, a skipped witness, a truthy string and duplicate browser names. Verify the intended failure reason and a valid passing control for each. |

Keep the historical checks. For any newly reproduced gap, capture the failing case first, fix it at the highest effective layer, and bind the executed check in the owning project's existing ledger and registry. In Daybook that includes [correction-checks.json](../verification/correction-checks.json). Require red and green evidence, one scoped commit per defect class and the same check locally and in CI. Do not record a proposed fix as closed. The workflow must work without requiring the operator to remember a slash command.

## Review handoff

Planning only at `7ec921b`. The two draft files are the entire proposed change. Bootstrap dry-run, doctor, static pointer inspection, installer dry-run, two disposable symlink probes and twelve existing offline shared-tool tests ran during planning. No Reflect behavior, new enforcement, commits, live client probes, hosted runs or releases were executed. Review the Reflect plan and the separate global default. After approval begin R0 for Daybook and G1 for the shared policy in their respective checkouts.

## Five-finding repair execution · 2026-12-18

Authorized by Snow's request to repair all five remaining findings in HANDOFF.md. Preserve the initial dirty Daybook and shared checkouts and the F1/F5 protections. Root owns Daybook form/action logic, unit/model tests, mutation witnesses and correction bindings; a bounded browser worker owns J20 helpers; a shared-tools worker owns F3/F6/F7 in `~/.agents`. An independent read-only reviewer assesses the resulting candidate. No publication is authorized.

Reuse the seven-stage policy above: quick, full, deep and replay required; live provider work excluded; hosted and release pending authority. Client runtime selection and execution are separate evidence and remain UNPROVEN unless actually observed under existing authority/budget.

- F2: submit only dirty cell fields (including empty prompt/answer values); retry against latest record; both edit orders, refresh/no refresh, unchanged prompt and same-field conflict controls.
- F4: clear only the failed submission's section/cell keys and grid reminder key when submitted; preserve all unrelated drafts, dates and completion fields.
- F3: reject zero-test/missing/skipped/unrelated typed runner results; retain real named positive assertions and failing/omitted/combined controls.
- F6: English/Chinese planning restrictions win at intake and persist through corrections until explicit implementation authorization.
- F7: distinguish inert references, native executable wiring and observed execution; preserve native omission controls and report the six-scenario client matrix separately.

Evidence: fresh `output/playwright/five-findings/` (initial state backup and red/green logs), J20 browser artifacts, canonical correction bindings, targeted mutation catalog, clean candidate full gate and independent review. F2/F4 regression seam is the real form adapter → conditional write → conflict/retry/discard transition, with a bounded field/order/refresh/clear matrix and browser persistence checks.
