# Edit a narrow week by keyboard

Use Plan after Arrange my week in Move and Add / remove modes to edit a narrow week by keyboard.

## Sub-features

- `J10b-start` Click Remove this block on .wp-block and Undo edit at each width.
- `J10b-finish` Use arrows in Move, Enter and Delete in Add / remove.

## How to get to it (user POV)

Open Plan after Arrange my week in Move and Add / remove modes.

## Driving it with Playwright

Preconditions: [the J10b journey](../../../../verification/journeys/j10b-edit-week-narrow.spec.mjs) provides one-hour blocks at 1280, 1024 and 390 pixels.

- **Run** `.claude/skills/verify-daybook/journey.sh J10b` from the repository root.
- Click Remove this block on .wp-block and Undo edit at each width.
- Use arrows in Move, Enter and Delete in Add / remove. Try a past slot and [data-drop=inbox].
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J10b/checks.json`.
- **Check the result**
  - ✕ is on top at every width and removes.
  - Focus kept.
  - Inbox drop and past hours change nothing.

## Gotchas

A visible button can be covered. Require actual removal and retained keyboard focus.
