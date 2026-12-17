# Review Coach proposals

Use Coach at /#coach and the Day tab to review Coach proposals.

## Sub-features

- `J5-start` Use #coach-text and Send to request Thesis progress and a move to 19:00.
- `J5-finish` Apply, check Day, Undo and reload.

## How to get to it (user POV)

Open Coach at /#coach and the Day tab.

## Driving it with Playwright

Preconditions: [the J5 journey](../../../../verification/journeys/j5-coach.spec.mjs) provides Thesis, Read paper and Groceries in the replay fixture.

- **Run** `.claude/skills/verify-daybook/journey.sh J5` from the repository root.
- Use #coach-text and Send to request Thesis progress and a move to 19:00. Inspect the proposal before Apply.
- Apply, check Day, Undo and reload. Request deletion and try competing tabs and interrupted Undo.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J5/checks.json`.
- **Check the result**
  - The context sent has done/planned hours = data files and the reply cites them.
  - `items.json` unchanged before Apply, changed after, restored by Undo.
  - Trace `coach@3` with validator + user outcomes (applied, then undone).
  - Chat in `chats.json` after reload.
  - No applyable delete, Groceries kept.
  - D4: no note text in any trace.
  - A second tab cannot undo a pending Apply.
  - A failed Undo survives reload and removes the single added task on retry.

## Gotchas

Never include personal notes. Check the trace for leaked note text and ensure failed Undo remains retryable.
