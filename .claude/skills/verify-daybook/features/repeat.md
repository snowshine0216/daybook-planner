# Schedule minutes and repeat tasks

Use Day at /#day, the task card and Edit dialog to schedule minutes and repeat tasks.

## Sub-features

- `J15-start` Fill #qa-title with Read 30m @9:30-10:00 #growth.
- `J15-finish` Duplicate and Undo, copy and paste on the next day, set #ed-repeat to daily, delete one occurrence and edit future ones.

## How to get to it (user POV)

Open Day at /#day, the task card and Edit dialog.

## Driving it with Playwright

Preconditions: [the J15 journey](../../../../verification/journeys/j15-minutes-copy-repeat.spec.mjs) provides an empty task list and the journey clock.

- **Run** `.claude/skills/verify-daybook/journey.sh J15` from the repository root.
- Fill #qa-title with Read 30m @9:30-10:00 #growth. Drag to 10:15, set #ed-slot to 11:05 and #ed-dur to 25.
- Duplicate and Undo, copy and paste on the next day, set #ed-repeat to daily, delete one occurrence and edit future ones.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J15/checks.json`.
- **Check the result**
  - `items.json` holds exact `startMin`/`durationMin` and synced `slot`/`hours`.
  - Drag snaps to 15-min slot.
  - Duplicate & keyboard copy-paste create independent open copies.
  - `recurrences.json` stores series + exceptions.
  - "This & future" preserves past title and updates future occurrences.

## Gotchas

Move focus away from inputs before keyboard copy. Check past and future titles separately.
