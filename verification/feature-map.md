# Feature map and journeys (Rule 2)

Each journey drives the real UI against the real server with a temp data dir and then checks the data **on disk** (localStorage before T1). Evidence goes to `verification/runs/<runId>/<J>/` (step screenshots + `checks.json`).

| Id | Journey | Observable outcome (asserted) | Task | Status |
|---|---|---|---|---|
| J0 | Add a task @14 → drag to 16:00 → defer "Low energy" | stored (server API) slot 14 → 16; date = next day, `defers[0].reason`; card leaves today | T0 | built |
| J1 | Add task → restart server → reload | footer "Saved on this Mac"; task still listed; `items.json` on disk has it; daily snapshot exists | T1 | built |
| J2 | Type 3 goals → Understand (replayed answer) → edit a draft → Save → reload | 3 pursuits with kind/effort/deadline, every URL verbatim in exactly one pursuit, my edit saved, review written to the trace outcome + a user span | T4 | built (`j2-goals-to-pursuits.spec.mjs`) |
| J3 | Plan: arrange → checks green → accept | linked blocks on Week view and in `items.json`; trace `outcome.user` set | T5 | built (`j3-arrange-week.spec.mjs`; replay by default, `E2E_LIVE=1` live) |
| J4 | Capture a learning linked to a goal, a question linked to its pursuit, a plain thought → Day layout → Notebook filters → link the thought to a task of the pursuit by editing → Goals → reload → old `#journal` link | `notes.json` holds kind + link for each; Notebook counts per kind / goal / not linked; goal card "Notes (3)" after reload; `#journal` opens Notebook. Overview: T13 adds that check here (Overview does not exist before T13) | T11 | built (`j4-notebook.spec.mjs`) |
| J5 | Coach: "how am I doing on X" → apply proposal → undo | cites real hours; disk diff applied then reverted | T12 | planned |
| J6 | Overview filters + search | counts equal counts from data files | T13 | planned |
| J7 | Open after 06:00, reload | exactly one morning brief | T14 | planned |
| J8 | Behind-pace fixture | "behind 2h" in Goals, Overview, brief | T14 | planned |
| J9 | Opt-in off → coach call; typed-DELETE wipe | no note text in any trace; wipe needs DELETE; trash file | T16 | planned |
| J10 | Drag a block onto busy → back; remove + undo; free time kept for the week; accept | violation shown (marked "from your edit") → green; override in `availability.json`; moved block stored pinned | T6 | built (`j10-edit-week.spec.mjs`) |
| J10b | At 1280 / 1024 / 390 px remove a 1 h block with its ✕; move a block with arrows; add with Enter; Delete; drop on the Inbox | ✕ is on top at every width and removes; focus kept; Inbox drop and past hours change nothing | T6 | built (`j10b-edit-week-narrow.spec.mjs`) |
| J11 | Pin a block → regenerate → accept → drag in Week | pinned block unchanged in the proposal and in the request sent; stored pinned; still drags in Week | T6 | built (`j11-regenerate-keeps-pin.spec.mjs`) |
| J12 | Paste 2-goal roadmap (EN + 中文, replay `j12-breakdown`) → over-budget December flagged → edit pursuit → green → Week zoom → accept → Plan → Goals | flagged (row + check, honest repair label) → green; roadmap, 2 goals, 5 milestones, 4 pursuits, week targets on disk; next 7 days arranged; goal cards on track with burn-up | T7 | built (`j12-roadmap.spec.mjs`) |
| J12b | A roadmap that cannot fit as written: the repair (crafted replay) cuts effort and moves a date → its answer is not used, changes and the model's note shown → pick "raise the budget" → move hours myself → add a pursuit with a prerequisite → add/remove a goal → an incomplete row blocks accept → accept → tick a milestone | the tree keeps what I wrote; each change named; options fix the shortfall; on disk: my budget, moved hours, the added pursuit's prerequisite; breakdown trace `repairedBy` the repair (`breakdown-repair@1`); the ticked milestone is `done` after reload | T7 re-grade | built (`j12b-roadmap-guard.spec.mjs`) |
| J13 | Export plan + progress report (downloads) → empty the plan → import file → preview → merge → export again; import again; replace with a wrong word, then REPLACE; a .md roadmap | files equal except `exportedAt`; preview counts match the file; re-import adds 0; wrong word changes nothing; REPLACE leaves a snapshot on disk holding the old plan; .md goes to the roadmap box | T8 | built (`j13-plan-file.spec.mjs`) |
| J14 | Traces screen after a plan journey | count and total cost equal a script summing `data/traces/*.jsonl`; label on disk | T9 | built (`j14-traces.spec.mjs`) |
