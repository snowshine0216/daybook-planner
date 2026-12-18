# Handoff

## Active work — repair five remaining findings

**18 December 2026 · Repair handoff for the next agent.** The latest review found three P1 issues (F2, F4, F3) and two P2 issues (F6, F7). F1 and F5 passed their original reproductions. Keep their regression coverage. The earlier verification-only request below is historical. This section describes the work for the agent Snow assigns to fix it.

| Priority | Finding | Owner and scope |
|---|---|---|
| P1 | F2 — retry overwrites another tab’s grid heading | Daybook · grid form and conflict retry |
| P1 | F4 — discarding one conflict deletes unrelated drafts | Daybook · draft ownership and discard |
| P1 | F3 — zero-test commands earn a local pass | Shared tools · evidence validation |
| P2 | F6 — English and Chinese planning restrictions go unrecognized | Shared tools · intent routing |
| P2 | F7 — a comment counts as enforcement and live client routing remains unproven | Shared tools · doctor and client verification |

**Preserve the working trees.** Both contain uncommitted fixes that were tested. Checking out the base commits alone loses those changes. Review the status and untracked files before editing. Do not reset, clean, stage unrelated work, or overwrite existing evidence. No browser or temporary server was left running by the reviewer.

- Daybook `snowshine0216/fangtooth` at `99b59a70165af3b381f652565942431d953b9094` plus local changes. See the [spec](docs/spec-reflect.md), [repair and verification requirements](tasks/plan-reflect.md), [criteria](tasks/plan.md) and [corrections C24–C27](verification/corrections.md).
- Shared checkout `~/.agents` on `fix/trust-workflow-audit` at `20bf64711345d2b1563d76c2f8f68741671e3880` plus local changes. In particular, `scripts/trust-loop/routing.mjs` and `run-policy-checks.mjs` are untracked. Shared paths below are relative to `~/.agents`. Check the [global proposal](tasks/plan-reflect.md#global-enforcement-proposal) for G1–G5.

## Evidence and decisions — latest recheck

The [full offline run](verification/runs/20261218T070020Z/verdict.json) passed 800 tests, 29 mutation checks, 23 browser journeys and 27 registered corrections. The [shared suite](output/playwright/reflect-recheck/shared.log) passed 46 tests. The Daybook verdict records `dirty: true`. The older signed grade covers an earlier revision. Neither result closes these five gaps. The additional probes below ran outside the passing suites. Logs are local and may be absent in a fresh checkout, so the reproduction steps are included here.

### F2 · P1 · Merge only the grid fields the user changed

**Reproduce in two Chrome tabs** on the same day and 九宫格 cell `c1`. In A, type only `A wrote this answer`. In B, customize only the heading to `B custom heading` and save. Without refreshing A, save A, wait for HTTP 409 and choose 合并并重试. The retry returned 200 and retained A’s answer, but the saved heading reverted to 每日小记. [Exact browser steps and before/after records](output/playwright/reflect-recheck/grid-conflict.log).

**Repair and prove.** [Grid submission](js/app/reflect-events.js#L73) sends the full cell, and [retryConflict](js/app/reflect-actions.js#L91) replays the stale patch. Use the cell’s dirty fields to build a partial patch, including deliberate clears. Merge against the latest stored cell. Assert after reload that both edits survive, including the reverse edit order and an untouched prompt. Retain visible conflict handling for competing edits to the same field. The earlier Deep form refresh case already passes. Extend [J20’s helpers](verification/journeys/reflect-e2e-checks.mjs) and the bounded two-tab tests to cover this distinct case.

### F4 · P1 · Discard only the conflicting draft

**Reproduce in two Chrome tabs** on the same date. In A, enter `Other Quick draft` in Quick → What went well? and switch to Deep without saving. Enter `First tab event` in A. In B, save `Second tab event` in Deep. Save A, wait for 409 and click 放弃草稿查看最新. Deep correctly shows B’s event. Switching back to Quick now shows an empty field. [Exact browser steps and result](output/playwright/reflect-recheck/discard-check.log).

**Repair and prove.** [discardConflict](js/app/reflect-actions.js#L100) clears every draft with the period prefix. Derive the exact draft keys from the failed submission, including the cell ID and whether the shared grid reminder was edited. Discard only the intended draft. Verify unrelated Quick, Deep, follow-up and other grid-cell drafts remain recoverable. Keep the existing date-switch, tip, checkbox and template-switch tests. Add the browser regression and a focused test for the draft keys.

### F3 · P1 · Require actual check results from dedicated runners

**Reproduce in a disposable clean Git fixture.** Define `test`, `check`, `e2e`, `fuzz`, `model`, `mutate` and `replay` in package.json. Set every script to `node -e "process.exit(0)"`. Commit the fixture locally and pass the real SHA, a fresh run ID and an isolated artifact directory to `runPolicyChecks`. Use the prompt “Add calendar input with concurrent saves, a browser view and API replay”. All seven commands returned zero, executed no tests and earned `LOCAL_PASS`. [Probe result](output/playwright/reflect-recheck/policy-controls.log). The original fallback-command bug is fixed, as shown by the [failing command control](output/playwright/reflect-recheck/handoff-probe.log).

**Repair and prove.** Inspect `scripts/trust-loop/run-policy-checks.mjs` lines 34–55. Direct runners derive proof from exit status and synthesize an assertion. Require actual, typed results tied to the expected checks and run. Empty, skipped, unrelated or missing results must never produce a pass. Preserve a positive fixture with real named assertions, the failing dedicated runners, omitted runners and combined-runner coverage. Add the zero-test control to `tests/trust-loop/enforcement.test.mjs`.

### F6 · P2 · Recognize planning-only instructions at intake

**Reproduce** with `deriveWorkflowPlan({ prompt })`, then `reassessPlan(plan, { corrections: ['you missed mobile'] })` in `scripts/trust-loop/routing.mjs`. [Recorded outcomes](output/playwright/reflect-recheck/policy-controls.log).

| Prompt | Observed intent | Stop before code, initial → reassessed |
|---|---|---|
| Plan only for the UI. | plan-only | true → true |
| Draft a plan, do not implement yet. | feature | false → false |
| 只写计划，先不要改代码。 | feature | false → false |

**Repair and prove.** Handle the last two prompts and equivalent explicit restrictions before feature or correction classification. All three must stay planning-only through corrections. Test that ordinary implementation requests still work and only explicit authorization lifts an existing stop. Keep the fixed reassessment behavior. Add the cases to `tests/trust-loop/routing.test.mjs`.

### F7 · P2 · Distinguish references, execution and client behavior

**Reproduce** in a disposable fixture with `scripts/gate-policy.mjs` and a `scripts/verify.mjs` containing only `// Unused example: gate-policy.mjs`. Inspect `diagnose({ repoDir }).policyWiring`. It reports `enforced: true` and lists the comment as a caller while runtime execution remains UNPROVEN. [Doctor result and client status](output/playwright/reflect-recheck/policy-controls.log). The [Daybook omission control](output/playwright/reflect-recheck/omission.log) already rejects a missing V6 two-tab test with and without `--task REFLECT`.

**Repair and prove.** Replace substring matching in `scripts/trust-loop/doctor.mjs`, starting at `findPolicyCallers`. Test comments, unused strings, unrelated filenames, an actual native caller and a deliberately omitted required check. Configuration discovery alone cannot establish execution. Preserve Daybook’s native omission checks. Verify actual skill selection and command execution separately for Claude, Codex and Antigravity using the [six plain-language scenarios](tasks/plan-reflect.md#automatic-invocation-without-reminders). All three were statically configured. No fresh live client probes ran. Only run authorized probes within budget. Report each unavailable client or scenario as UNPROVEN even if the doctor fix passes.

## Resume — repair and verify

1. Start with `source ~/.nvm/nvm.sh`, `git status --short --branch` and `git -C ~/.agents status --short --branch`. Reproduce F2 and F4 with the [J20 fixture](verification/journeys/j20-reflect-grid-privacy.spec.mjs), an isolated temporary store, fixed local date, disabled briefs and offline replay. Use fresh evidence paths under `output/playwright/`. Never use the personal planner.
2. Add failing controls first. Repair F2 and F4 in Daybook, then F3, F6 and F7 in the shared tools. Record each failure, passing control and regression in the owning project. Extend [Daybook’s executed correction bindings](verification/correction-checks.json) where applicable. Keep F1 task isolation and delayed-save protection, plus F5 reminder cancellation and cross-template preservation, covered by [J19](verification/runs/20261218T070020Z/J19/checks.json) and [J20](verification/runs/20261218T070020Z/J20/checks.json).
3. Run `npm run check:fast` during iteration, then `E2E_LIVE=0 npm run verify -- --task REFLECT` with a new disposable `DAYBOOK_DATA_DIR`. Run `node --test tests/trust-loop/*.test.mjs` from `~/.agents`. Require the new negative controls to detect the old behavior. Review the real stored values after conflict resolution.
4. For closure follow the repository’s clean-candidate procedure and `npm run gate -- REFLECT` under existing authority. Report exact revisions, evidence and remaining gaps per finding, separating quick, full, deep, replay, live, hosted and release. Do not reuse the old signature or claim a cross-client pass from static checks. No publication or release requested.

---

## Archive — initial verification request and original reproductions

The verification-only limits and seven-open count below describe the previous assignment. Use the five-item repair list above for current work.

## Active work — independent verification of Reflect and automatic checks

**18 December 2026 · Verification only · Seven open findings.** Snow wants another agent to independently reproduce the issues below. Start with F1–F3. Record the observed behavior before proposing any repair. No fixes, new grade, publication or changes to global configuration are authorized by this handoff. Earlier coach work is archived below.

- Daybook branch `snowshine0216/fangtooth` at `99b59a70165af3b381f652565942431d953b9094`. This is a grade-only commit over implementation `a30bed21b888d81356573ed4cff4af491f8de09f`. This handoff is a later documentation edit.
- Shared tools in `~/.agents` on `fix/trust-workflow-audit` at `20bf64711345d2b1563d76c2f8f68741671e3880` **plus local changes**. Inspect the installed files in place. The two runner modules are untracked, so a checkout of that commit alone will miss them. Preserve unrelated edits, existing runs and the user's data. No verification worktree or test server is active from this review.
- References include the [Reflect spec](docs/spec-reflect.md), [R0–R12 and V1–V10](tasks/plan-reflect.md), [global proposal G1–G5](tasks/plan-reflect.md#global-enforcement-proposal), [registered criteria](tasks/plan.md), [journey map](verification/feature-map.md) and [signed verdict](verification/verdicts/REFLECT.md). The draft wording at the end of the plan predates implementation.

## Evidence and decisions — previous review

| Check | Observed result | Limit |
|---|---|---|
| `npm run complete -- REFLECT 20261218T061807Z` | Existing signed grade validated before this handoff edit | Historical run only. The command checks for a clean tree. Preserve this edit and use a clean matching checkout if revalidating. |
| `npm run check:fast` | Rules, type checks and 788 tests passed | Focused review, no new full gate |
| `node --test tests/trust-loop/*.test.mjs` from `~/.agents` | 42 passed | Additional negative controls below exposed gaps |
| `node ~/.agents/scripts/trust-loop/doctor.mjs --repo "$PWD"` from Daybook | Zero issues | Static discovery only |

The historical run is local under `verification/runs/20261218T061807Z/`. [J19](verification/journeys/j19-reflect-daily.spec.mjs) and [J20](verification/journeys/j20-reflect-grid-privacy.spec.mjs) provide fixtures. Screenshots below are local, gitignored and secondary to the saved records. The earlier disposable store was removed. Reproduce with fresh synthetic data.

### F1 · P1 · Completion text can be saved on the wrong task

**Observed in Chrome.** Add Alpha and Bravo on Day. Mark Alpha done. Enter `Only for Alpha` in 做了什么 and leave the editor open. Mark Bravo done. The title changed to Bravo while Alpha's text remained. Save wrote the text into Bravo's `completion.accomplished`. Alpha had no summary. [Screenshot](output/playwright/reflect-review/wrong-task.png).

**Verify** that Bravo never inherits Alpha's fields, Alpha's unsaved text remains recoverable and a delayed response for one task cannot dismiss the other editor. Compare both IDs in `items.json`. Inspect [completion editor](js/views/completion.js), [paintCompletion](js/app.js#L87) and [toggle and save](js/app/actions.js#L72). The editor reuses field IDs across tasks. J19 saves the first task before checking the second.

### F2 · P1 · A refreshed stale tab can erase an acknowledged reflection

**Observed in Chrome with two tabs.** In A, open the same day's Deep form and type only an event. In B, save an assumption and next action with tomorrow's reminder enabled. Confirm revision 1 on disk. Return to A and wait for the reviews GET. The original reproduction dispatched `document.dispatchEvent(new Event('visibilitychange'))` in the visible tab to exercise the refresh handler and confirmed HTTP 200. A still displayed stale empty fields. Save A. Revision 2 had the event, blank assumption and next action, and `experiment: null`. The UI said 已保存. [Screenshot](output/playwright/reflect-review/stale-save.png).

**Verify** that B's saved fields survive or A sees a conflict with a recoverable draft. Test with and without refresh, same-field and disjoint edits. Inspect [refresh and repaint](js/app.js#L196), [draft restoration](js/io/preserve.js) and [saveDeep](js/app/reflect-actions.js#L32). The save uses the most recently loaded revision while the form retains older values. J20 covers Quick versus Deep. The [two-tab model](tests/lib/reflect-models.test.mjs) assigns different sections to each tab.

### F3 · P1 · The shared runner can claim checks that never ran

**Reproduced in a disposable project.** The probe below supplied intentionally failing fuzz, model and replay commands. All three were skipped. The runner credited `mutate` three times and `verify` twice, then returned `LOCAL_PASS` with no missing proof. This concerns the portable runner. It does not invalidate Daybook's separate historical signature.

**Verify** exact command execution and named assertions. An omitted required check must be UNPROVEN or fail. A failing check must block success. A combined runner must demonstrate each check it claims. Inspect `~/.agents/scripts/trust-loop/verify-map.mjs` lines 5–20 and `run-policy-checks.mjs` lines 17–48. Repeat with real task and revision metadata to separate identity checks from runner selection.

### F4 · P2 · Unsaved writing and reminder selections disappear

**Observed in Chrome.** Enter a distinctive unsaved event in Daily Reflect. Check 明天提醒我试一次 and open the tip drawer. The checkbox reset. Switch to Quick and back to Reflect. The event disappeared without warning.

**Verify** typed answers, checkboxes and selected outcomes survive repaints and mode changes or prompt before discard. Repeat on grid cell and date switches and confirm no cross-date leakage. Inspect [captureDrafts and restoreDrafts](js/io/preserve.js), [mode switching](js/app/reflect-events.js) and [paint](js/app.js#L96). The current snapshot covers matching mounted field IDs and values only.

### F5 · P2 · Reminder cancellation and sharing across templates are inconsistent

**Reproduced through the action functions.** Save Deep with action First and reminder enabled. Save action Second with the reminder unchecked. First remained scheduled. Separately save a grid action with a reminder. Open Deep with an empty next action and save using the default checked state. The grid experiment became null.

**Verify in the browser** that deliberate cancellation removes the intended cue, editing unrelated fields preserves the other template's experiment and only an intentional replacement changes the shared action. Check the stored record and next-day Day cue with briefs off. Inspect [saveDeep and saveGridCell](js/app/reflect-actions.js#L32), [Deep checkbox](js/views/reflect-deep.js#L93) and [grid checkbox](js/views/reflect-grid.js#L46).

### F6 · P2 · A correction can remove a planning-only restriction

**Reproduced with the routing functions.** The probe below changed `stopBeforeCode` from true to false after a request to include mobile in a plan. This proves a routing error. No client was observed starting an implementation.

**Verify** that clarifying or correcting a plan keeps the stop in effect until implementation is explicitly authorized. Inspect `~/.agents/scripts/trust-loop/routing.mjs` lines 129–154, especially the conjunction combining the two stop flags.

### F7 · P2 · Automatic enforcement across clients remains unproven

**Code inspection.** The shared router returns `autoSkills`. The portable runner derives a fresh plan from inputs, while Daybook's native gate has its own criterion checks. The review found no call to the shared runner from Daybook's scripts, package scripts, hooks or CI. `~/.agents/scripts/trust-loop/doctor.mjs` lines 117–132 treat the presence of `scripts/gate-policy.mjs` as policy detection. A green doctor result alone cannot establish execution.

**Verify** by tracing the actual caller or equivalent native integration. In a disposable fixture omit one required check and show the native gate refuses closure. Separately verify skill selection and command execution for plain-language requests in Claude, Codex and Antigravity. Use the plan's six scenarios. Keep untested client/scenario pairs UNPROVEN. No live or paid probes without existing authority and budget. Preserve the explicit-only status of `correct`. An actual operator correction should route to `correction-guard`.

## Resume — independent verifier

1. From Daybook run `source ~/.nvm/nvm.sh`, `git status --short --branch` and `git rev-parse HEAD`. Also capture `git -C ~/.agents status --short --branch`. Record any revision drift. The SHA-256 fingerprints at handoff are `7308ad6a25479dbb70f4f3bbba9238f3d2f637a36d83cbd87d0f71583ea302c6` for `routing.mjs` and `b384f058d6c3fcd60dbcce33bb2f92cce17b3b7631556b062c772cf0a714c9f0` for `run-policy-checks.mjs`.
2. Use the `playwright` and `verify-daybook` skills for F1, F2, F4 and F5. Follow J19's `startServer` setup with an OS-assigned port, temporary data directory, empty provider environment, disabled proactive briefs and a fixed local date. Never attach to the personal planner. Capture fresh evidence in a new subdirectory under `output/playwright/`. Compare saved records before and after each action. Close the disposable server and browser.
3. Run this offline F3/F6 probe with Node 24. It writes only to a fresh temporary fixture and removes that fixture on exit. The zero commit is a synthetic control. Inspect the command list even if the overall result changes.

```sh
node --input-type=module <<'JS'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const tool = file => import(pathToFileURL(join(homedir(), '.agents/scripts/trust-loop', file)))
const { runPolicyChecks } = await tool('run-policy-checks.mjs')
const { deriveWorkflowPlan, reassessPlan } = await tool('routing.mjs')
const dir = mkdtempSync(join(tmpdir(), 'reflect-review-'))
try {
  const pass = 'node -e "process.exit(0)"'
  const fail = 'node -e "process.exit(1)"'
  const scripts = { test: pass, check: pass, mutate: pass, verify: pass,
    fuzz: fail, model: fail, replay: fail }
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts }))
  const result = runPolicyChecks({
    repoDir: dir, artifactRoot: join(dir, 'proof'), task: 'T1',
    commit: '0'.repeat(40), runId: 'review',
    prompt: 'Add calendar input with concurrent saves, a browser view and API replay'
  })
  console.log('F3', result.executed, result.report.overall, result.report.missingProof)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
const plan = deriveWorkflowPlan({ prompt: 'Plan only for a new UI. Stop before coding.' })
const revised = reassessPlan(plan, { corrections: ['You missed mobile in the plan'] })
console.log('F6', plan.stopBeforeCode, revised.stopBeforeCode)
JS
```

4. For F7, report what is enforced locally and what needs authorized runtime evidence. Return a row for every F1–F7 with **reproduced**, **could not reproduce** or **unproven**, the exact revision, steps, expected and actual results, and evidence paths. Distinguish fresh results from prior observations. A green baseline alone does not resolve a finding. Keep quick, full, deep, replay, live, hosted and release evidence separate. No new signing or release is requested.

---

## Historical handoff — earlier coach and scheduling work

The remainder predates Reflect. Its branch, work queue and next actions are historical.

## Active work

- Goal and accepted scope: turn Daybook into a local-first LLM planning coach. Spec `docs/SPEC.md` (APPROVED v2) and tasks `tasks/plan.md` T0–T17 (APPROVED v2). The whole backlog and local scoped commits are authorized. Checkpoints with Snow come after T3 (done: nothing to decide), T10 and T17.
- Spec and ticket links: `docs/SPEC.md` (§15 lists post-approval clarifications, including the T7 re-grade rows dated 2026-12-16 and the T9 cases dir), `tasks/plan.md`, `verification/feature-map.md`.
- Integration branch and current commit: `feat/llm-coach` @ HEAD (see `git log`). `origin` exists. No push, PR or merge without Snow's go-ahead.
- Ready, active and blocked tickets:
  - T4–T9: **PASS**. T7 re-grade PASS (`f239dd9`); its 4 should-fix items (pinned week targets, kept prerequisites, cap box race, "+ Pursuit" scope cut) and nit N-b are fixed in `25c21bb` + `b362d84`.
  - T10: **PASS** (`916dc67`, verify `20261215T201455Z`). Grade follow-ups S2–S4, N1, N2, N5 fixed in `be76c1f`; report re-rendered and calibration re-picked in `e85257c`. S1 (grader independence) and N3/N4 (gold) wait for Snow.
  - **T10 checkpoint held (Snow: "agree", accept both intake readings, labels later).** Applied:
    - Intake gold C3 (`074e6cd`, grader `c135a81`): "before Christmas" = 12-24 or 12-25; skill or practice for practice-like goals.
    - Schedule grader reads the locked gold (`gave_up_gold`, `3bec74c`); grader code locked (graders + 17 app modules, `ecd9610`): re-lock with `node evals/make-cases.mjs --lock-only` in its own commit after reviewing any change (done twice: `c868142`, `11da06f`).
    - Breakdown: 180 s timeout for roadmap jobs (`1bb93c9`); prompt `breakdown@3` = weeks per month + round-down cap, but hours the user wrote win (`81e20d0`). `@2` alone made both models cut b09's 80h to fit (recorded in `evals/results/2026-12-16-2`).
    - Daily cap meaning and the T7 B1 rule stand as built.
  - Latest numbers: intake 100% deepseek / 94% qwen (`2026-12-16-2`); breakdown 100% deepseek / 97% qwen, infeasible honesty 100% (`2026-12-16-3`); schedule 100% / 100% (`2026-12-16`).
  - Open for Snow: label the 6 files in `evals/calibration/` (judge scores in `evals/calibration/judge/`, read after), then `npm run eval -- --report-only evals/results/2026-12-16`.
  - T11 (notebook): **PASS on re-grade** (`318ae24`, verify `20261216T004151Z`). First grade FAIL (`0ad0e65`) only because Overview (T13) can't exist yet; Snow approved moving that J4 check to T13 (`a2f422a`, SPEC §15). Grade fixes in `3792595` + `19ef73c`. Open nits: kind-pill counts ignore the goal filter; "Not linked" filter has no named J4 check (add when T13 extends J4).
  - **Binary scoring (Snow 2026-12-16, canonical rule in `CLAUDE.md`, ledger C4):** judge `judge@2` answers specific "Yes if …" questions (schedule: spread, urgent, fit, accept; breakdown: order, checkable, covers, accept); report = share of yes; agreement = % equal + κ + disagreement kinds. The 6 calibration files now ask those questions; their answers were re-judged with `node evals/rejudge-calibration.mjs` (¥0.025, `7e796f0`). Results judged with judge@1 keep their original report. Also added to `~/.claude/CLAUDE.md` (Code style).
  - T12 (coach): **PASS on third grade** (verify `20261216T011758Z`, verdict `verification/verdicts/T12.md`). Coach tab, `chats` collection, proposals add/move/schedule/done/defer (no delete; pinned tasks never moved; today's started hours are past; re-checked at apply; applied whole or rolled back; undo kept in the chat), context with `effortHours`/`scheduledHours`/`expectedHours`, one repair call for a non-JSON answer (live deepseek once returned an empty body), prompt `coach@3`, D4 notes off (`notesOptIn` state, Settings switch in T16). J5 passes on replay and live (`J5-live/` in the run dir; live spend ≈ ¥0.03 total). Open nit for T15: in replay "cites hours" is pre-written; the coach eval suite must test it live with repeats.
  - T13 (overview): **PASS on re-grade** (verdict `verification/verdicts/T13.md`; final verify `20261216T015122Z` @ `3c6ac9d` after the re-grade nits). Overview tab: KPI tiles (tasks this week, goal hours vs this week's targets, overdue, inbox, notes by kind), goals + pursuits table (plus a "Pursuits with no goal" group), task table and notes timeline with one filter bar (search, goal / no goal, status, when). "No goal" means belongs to no goal for tasks and notes alike. First grade FAIL: goal hours counted goal-less Plan pursuits (M1), "No goal" dropped notes linked to goal-less tasks (M2). J6 (33 checks) counts everything from the data files itself; J4 has the Overview check and a named "Not linked" check (16 checks).
  - `.env` (Snow 2026-12-16, "Own .env, you fill it"): `.env.example` holds names only; `npm start / eval / verify / traces` use `node --env-file-if-exists=.env`, `playwright.config.mjs` loads it; shell variables win. Snow creates `.env` and pastes the values; agents never write values (`6f08253`).
  - **Verification skill: waiting on Snow.** `/create-verification-skill` is user-invoke only (the Skill tool refuses it and its workflow must not be copied by hand). Snow runs `/create-verification-skill` to rebuild `.claude/skills/verify-daybook` (feature files per journey J0–J14 incl. J6, Playwright specs referenced from `verification/journeys/`, launch/doctor/cleanup/prove scripts), then `/maintain-verification-skill` for upkeep. `verification/feature-map.md` is the current source for its feature map.
  - T14 (proactive): **PASS on fifth grade** (`7a7c785`, graded code `6424a7f`, verify `20261216T054736Z`, verdict `verification/verdicts/T14.md`). Morning / evening briefs and the Sunday check-in on the Day view (cards above the timeline), records in `briefs` keyed by period, `npm run brief`. Grades: FAIL (checks M1/M2, untimed tasks M3, per-tab guard M4) → FAIL (Monday Regenerate D1, two-window Apply D2, done check D3) → FAIL (stuck applying/undoing D7) → PASS (should-fix D11 resumed Apply) → PASS. What came out of the grades is in SPEC §15 "T14 grade": a conditional PUT (`x-daybook-if-updated`, 409; stamp = `rev`, else `updatedAt`), claims for periods and for check-in Apply / Undo / Dismiss, resumable Apply / Undo, Regenerate only for the current period. Live smoke 3× on both models, 6/6 first try each time; T14 live spend ≈ ¥0.14 in total. All 18 recorded live answers pass the final checks (`T14-live-recheck.txt`).
  - J10b flake fixed (`6dea189`): its keyboard step raced the cell's refocus frame (seen once in ~5 full runs).
  - T15 (evals summary + coach): **PASS** on re-grade and focused re-grade (verdict `verification/verdicts/T15.md`; graded `7ee09bf`; final verify `20261216T073604Z` after R1/R2). 5 suites (`SUITES`). Summary: 10 hand-counted datasets; the grader rebuilds the facts with the app code, checks them against the hand stats, then the app's `checkBrief` plus pace / done / expected hours in their place. Coach: 10 chat turns; proposal policy, asked op, untouched ids, only the asked change, validator, cites, quoted titles, hour amounts from hour fields. Flows run the app's own pipelines (`runBrief`, `coachTurn`). Judge `judge@3` (binary). First grade FAIL: 「」 quotes invisible (false passes). Fixes also tightened the app's brief checks (CJK quotes and length, unquoted and Chinese done claims; re-grade N1: a Chinese claim needs 已 or 了). Unit tests run in UTC. Live run `evals/results/2026-12-16-6`: summary 100% both models; coach qwen 100%, deepseek 93% (c02: a derived 16h, a translated title); total T15 spend ≈ ¥1.7. `-4`/`-5` are earlier runs (re-graded in `T15-regrade.txt`). Known limits in SPEC §15 "T15 re-grade".
  - Snow approved c07, c10 and e02. The three fixtures, targeted checks and UTC eval clock are locked at `e39e28d`. Coach calibration is deferred.
  - T16 **PASS** on independent grade (`verification/verdicts/T16.md`). Full verification `20261216T074945Z` at `8938acf` passed 638 unit tests and 17 journeys. J9 uses disposable data and replay for the three consent states, saved model defaults, switches, diagnostics, separate typed deletions and trash snapshot. Close other tabs and finish CLI writes before wiping. The write queue is per server process.
  - T17 **PASS** on independent grade (`verification/verdicts/T17.md`). Clean verification `20261216T081616Z` at `e90977d` passed all 658 unit tests and 17 journeys. Independent assessment and repairs in `docs/T17-review.md`. J5 covers active-tab interleaving and failed Undo. J13 covers remapped prerequisites, malformed links and opening an imported pursuit without resources.
  - T17 live results in `evals/results/2026-12-16-7/`. 612/612 trials, 142 usable ratings out of 143 judge requests, ¥4.4682 recorded including judging. Twelve timed-out attempts have unknown charges. Single default recommendation is DeepSeek Flash. Prefer Qwen with thinking for Coach and without thinking for intake. Keep DeepSeek for planning and briefs. No saved defaults changed. The overlap trap failed 8/9 times. Review changes before Apply.
  - Same-origin tabs in a single browser profile coordinate Coach saves with Web Locks. Other clients and server writes outliving a tab remain outside that guarantee.
  - **Scheduling V2 (`docs/spec-scheduling-v2.md`, `tasks/plan-scheduling-v2.md`, C6): PASS on re-grade** (`verification/verdicts/V2.md`, graded commit `1b8d510`, verify `20261216T122427Z`).
    - **Minute-level slots (`e5fe463`):** additive `startMin`/`durationMin` synced with `slot`/`hours`; quick-add `@9:30`, `@9:30-10:00`, `@14 30m`, `@9:30 1h30m`; exact-minute Edit dialog + 5m presets; Day 15-min drag & resize snap; minute Coach proposals.
    - **Free time & display-hours UI (`326f7fa`):** `"HH:MM"` windows + date-range `ranges[]` + configurable visible timeline hours (`dayStartHour`–`dayEndHour`) in Settings and pre-arrange Plan bar; unsaved proposal-grid edits saved on Accept.
    - **Recurring pursuits & 15-min scheduler (`2f79238`):** additive `scheduleType: 'recurring'` (`daily` / `weekdays` / `days` / `weekly` + `sessionMinutes`, optional `deadline`), `intake@2`, `schedule@3` validator & 15-min greedy fallback placing every matching day.
    - **Task copy/paste & recurrence (`e6f66d9`):** card & dialog Duplicate, `Cmd/Ctrl+C` & `Cmd/Ctrl+V` clipboard, `recurrences` collection + rolling materialization + "This occurrence only" / "This and future" edit & delete.
    - **Evals & journeys (`77b108d`, `ddeb43b`, `59ec642`, `1b8d510`):** 4 new eval cases (`i13`, `i14`, `s25`, `s26`; all 68 existing cases untouched; `evals/gold.lock` re-locked separately), J15 & J16 journeys, `verification/feature-map.md` refreshed. Independent first grade caught 4 blockers (B1–B4: draft table select width, short-card Defer overflow, proposal grid 15m/30m padding/height, proposal grid 15-min drop targets & `displayHours.from` / `ranges[]` in `saveFree`); all fixed and passed re-grade.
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
| T11 | `20261216T004151Z` | PASS on re-grade (`318ae24`) |
| T12 | `20261216T011758Z` | PASS on third grade (first FAIL: disk check after Apply; second FAIL: Apply during a pending reply lost) |
| T13 | `20261216T015122Z` | PASS on re-grade (first FAIL: goal hours counted goal-less pursuits; "No goal" dropped notes) |
| T14 | `20261216T054736Z` | PASS on fifth grade (`7a7c785`; three FAILs first, see Active work) |
| T15 | `20261216T073604Z` | PASS on re-grade (first FAIL: 「」 quotes); N1–N4, R1/R2 fixed after; nits R3–R5 in SPEC §15 |
| T16 | `20261216T074945Z` | PASS, J9 13 checks, independent verdict at `8938acf` |
| T17 | `20261216T081616Z` | PASS at `e90977d`, 612 live trials and 239 browser checks |
| V2 | `20261216T122427Z` | PASS on re-grade at `1b8d510` (683 unit tests, 19 journeys / 262 checks; B1–B4 fixed) |

Unit totals and journeys: 683 unit tests (`npm test` runs in UTC). Journeys (19):

| Journey | Checks |
|---|---|
| J0 | 5 |
| J1 | 6 |
| J2 | 15 |
| J3 | 18 |
| J4 | 16 |
| J5 | 19 |
| J6 | 33 |
| J7 | 23 |
| J8 | 7 |
| J9 | 13 |
| J10 | 12 |
| J10b | 10 |
| J11 | 11 |
| J12 | 14 |
| J12b | 16 |
| J13 | 13 |
| J14 | 8 |
| J15 | 10 |
| J16 | 13 |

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
- T1 D6/D7/D9: fsync, cross-process lock, snapshot race. T14 added compare-and-swap inside one process (the server's write queue); `npm run brief` and the server are two processes, so their compare-then-write is not atomic across them (a CLI run racing a tab in the same second). Still open.
- T14 nits (verdict `T14.md`): D4 the cloud store's `putIf` has no compare-and-swap; D6 at 390px the brief cards come after four side panels (app-wide mobile order); D12 done-check heuristics (e.g. `After lunch you finished "X", so …` not flagged); D14 / D19 two-window races only reachable with held requests; D16 a resumed Apply puts back a saved block the user deleted; D17 an interrupted check-in left a week+ (disappears the Monday after; sits under the new one on Sunday; a passed date keeps Apply offered); D18 Undo later in the week also removes past / done blocks.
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
1. T17 checkpoint with Snow. Coach calibration remains deferred. The verification skill creation step stays with Snow as requested.
2. Whenever Snow labels the calibration files: `npm run eval -- --report-only evals/results/2026-12-16-7` and commit the report.

Gotchas:
- T17 grader N1 corrected in the final handoff. N2 is a pre-existing narrow Overview table limitation. Scroll horizontally to see the far edge of pace badges.
- A journey that seeds data through the API must reload the page; a hash change alone keeps the old state.
- Playwright runs the journeys in file order (j0, j1, j10, j10b, j11, j12, j12b, j13, j14, j2, j3, j4).
- Notes have additive `kind` + `link`; a goal's notes include notes linked to its pursuits and to their tasks (`js/lib/notebook.js`). The legacy review summary receives no note text. The Planning Coach uses the explicit Settings opt-in. Replay files load in name order, and the first match wins. Each journey clears its own collections first.
- Gate commits on the real exit code (`npx playwright test; echo $?`), never on `| tail`. A chain like `cmd; echo $?; git commit` does NOT gate: use `rc=$?; [ $rc -eq 0 ] && git commit` (slipped once in T12, `a0d042d`).
- Journeys that call the coach: `E2E_LIVE=1` with keys loaded runs them live; check ops on disk, not words in cards (a live coach says "instead of deleting it").
- Regexes in tests must not hold a lone `"`, because `check-rules` counts it as a string start.
- Kill orphaned e2e servers on port 4318 before re-running Playwright. Graders use 4319 and up (the latest is 4340–4349).
- Never commit while a live eval run is going: results.json stamps the commit and dirty flag at the end of the run.
- Any change to a module the graders import (see `graders` in `evals/gold.lock`) makes `npm run eval` refuse until re-locked: review, then `node evals/make-cases.mjs --lock-only` in its own commit.
- `make-cases` rewrites only the suites passed with `--suite` (a full rebuild would regenerate schedule/breakdown gold from today's app code: ask Snow first).

Environment details are in `FACTS.md`. Use the npm scripts to load the gitignored local `.env`. Never print key values.

Next action for Snow: run `/create-verification-skill` (refreshed `verification/feature-map.md` covers J0–J16), label `evals/calibration/` when ready, or run live evals on the 4 new V2 cases (`npm run eval -- --suite intake,schedule --cases i13-daily-habits-mix,i14-weekly-weekdays-habits,s25-daily-habits-30m,s26-weekly-habit-and-range --models qwen,deepseek --repeats 3`).
