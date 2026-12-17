# Keep original roadmap constraints

Use Goals at /#goals to keep original roadmap constraints.

## Sub-features

- `J12b-start` Click Break it down and inspect #rm-source.
- `J12b-finish` Add and remove a goal.

## How to get to it (user POV)

Open Goals at /#goals.

## Driving it with Playwright

Preconditions: [the J12b journey](../../../../verification/journeys/j12b-roadmap-guard.spec.mjs) provides the infeasible roadmap and a repair that changes user constraints.

- **Run** `.claude/skills/verify-daybook/journey.sh J12b` from the repository root.
- Click Break it down and inspect #rm-source. Choose Raise the budget to 3h/week, move hours and add a prerequisite.
- Add and remove a goal. Clear a required field, check blocked acceptance, Undo edit, accept and tick a milestone.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J12b/checks.json`.
- **Check the result**
  - The tree keeps what I wrote.
  - Each change named.
  - Options fix the shortfall.
  - On disk: my budget, moved hours, the added pursuit's prerequisite.
  - Breakdown trace `repairedBy` the repair (`breakdown-repair@1`).
  - The ticked milestone is `done` after reload.

## Gotchas

Verify the original effort and date before accepting any user edits. A silent rewrite fails.
