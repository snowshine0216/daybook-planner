# Break down a roadmap

Use Goals at /#goals, Plan and Goals again to break down a roadmap.

## Sub-features

- `J12-start` Click Break it down.
- `J12-finish` Choose Week in Zoom, Accept plan and inspect the next seven days and goal cards.

## How to get to it (user POV)

Open Goals at /#goals, Plan and Goals again.

## Driving it with Playwright

Preconditions: [the J12 journey](../../../../verification/journeys/j12-roadmap.spec.mjs) provides the bilingual two-goal December roadmap recording.

- **Run** `.claude/skills/verify-daybook/journey.sh J12` from the repository root.
- Click Break it down. Check #rm-source and #roadmap-checks before and after editing the pursuit.
- Choose Week in Zoom, Accept plan and inspect the next seven days and goal cards.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J12/checks.json`.
- **Check the result**
  - Flagged (row + check, honest repair label) → green.
  - Roadmap, 2 goals, 5 milestones, 4 pursuits, week targets on disk.
  - Next 7 days arranged.
  - Goal cards on track with burn-up.

## Gotchas

The initial over-budget state must be visible before the edit.
