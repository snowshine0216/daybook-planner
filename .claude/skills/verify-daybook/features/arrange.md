# Arrange a week

Use Plan at /#plan and Week at /#week to arrange a week.

## Sub-features

- `J3-start` Set #plan-cap and #plan-model, click Arrange my week and inspect #arrange-checks.
- `J3-finish` Click Add blocks to my week using the displayed count.

## How to get to it (user POV)

Open Plan at /#plan and Week at /#week.

## Driving it with Playwright

Preconditions: [the J3 journey](../../../../verification/journeys/j3-arrange-week.spec.mjs) provides the seeded pursuits, existing tasks and daily cap.

- **Run** `.claude/skills/verify-daybook/journey.sh J3` from the repository root.
- Set #plan-cap and #plan-model, click Arrange my week and inspect #arrange-checks.
- Click Add blocks to my week using the displayed count. Check Week, undo via #toast .toast-undo and exercise the keep path.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J3/checks.json`.
- **Check the result**
  - Linked blocks on Week view and in `items.json`.
  - Trace `outcome.user` set.

## Gotchas

Check the saved links before Undo and ensure original tasks survive.
