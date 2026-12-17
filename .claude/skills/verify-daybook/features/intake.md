# Turn goals into pursuits

Use Plan at /#plan to turn goals into pursuits.

## Sub-features

- `J2-start` Choose Understand and edit #dr-d1-effortHours in #intake-drafts.
- `J2-finish` Save 3 pursuits and reload.

## How to get to it (user POV)

Open Plan at /#plan.

## Driving it with Playwright

Preconditions: [the J2 journey](../../../../verification/journeys/j2-goals-to-pursuits.spec.mjs) provides three goals with resource links and the intake recording.

- **Run** `.claude/skills/verify-daybook/journey.sh J2` from the repository root.
- Choose Understand and edit #dr-d1-effortHours in #intake-drafts.
- Save 3 pursuits and reload. Edit makemore, delete backtrader with Confirm?, then Understand and Discard another draft.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J2/checks.json`.
- **Check the result**
  - 3 pursuits with kind/effort/deadline, every URL verbatim in exactly one pursuit, my edit saved, review written to the trace outcome + a user span.

## Gotchas

Check link ownership before deleting. Discard must leave the saved pursuits unchanged.
