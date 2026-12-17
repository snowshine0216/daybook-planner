# Recover saved tasks

Use Day at /#day to recover saved tasks.

## Sub-features

- `J1-start` Add a life task at @10 using #qa-title.
- `J1-finish` Restart on the same port and reload Day.

## How to get to it (user POV)

Open Day at /#day.

## Driving it with Playwright

Preconditions: [the J1 journey](../../../../verification/journeys/j1-data-survives-restart.spec.mjs) provides a private restart server with briefs disabled.

- **Run** `.claude/skills/verify-daybook/journey.sh J1` from the repository root.
- Add a life task at @10 using #qa-title. Check #foot for Saved on this Mac.
- Restart on the same port and reload Day.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J1/checks.json`.
- **Check the result**
  - Footer "Saved on this Mac".
  - Task still listed.
  - `items.json` on disk has it.
  - Daily snapshot exists.

## Gotchas

A browser refresh alone cannot prove restart persistence.
