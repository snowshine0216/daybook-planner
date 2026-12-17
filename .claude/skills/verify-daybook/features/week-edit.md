# Edit proposed blocks

Use Plan after Arrange my week to edit proposed blocks.

## Sub-features

- `J10-start` Drag a .wp-block onto busy time and back.
- `J10-finish` Choose Free time, Keep for this week only and accept using Add blocks to my week.

## How to get to it (user POV)

Open Plan after Arrange my week.

## Driving it with Playwright

Preconditions: [the J10 journey](../../../../verification/journeys/j10-edit-week.spec.mjs) provides the seeded week with busy and free slots.

- **Run** `.claude/skills/verify-daybook/journey.sh J10` from the repository root.
- Drag a .wp-block onto busy time and back. Inspect #arrange-checks. Use Add / remove, Remove this block and Undo edit.
- Choose Free time, Keep for this week only and accept using Add blocks to my week.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J10/checks.json`.
- **Check the result**
  - Violation shown (marked "from your edit") → green.
  - Override in `availability.json`.
  - Moved block stored pinned.

## Gotchas

Distinguish the week override from a permanent default. Check pin state after saving.
