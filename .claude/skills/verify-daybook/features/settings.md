# Control preferences and privacy

Use Settings at /#settings and Coach to control preferences and privacy.

## Sub-features

- `J9-start` Change [data-setting] preferences and reload Coach.
- `J9-finish` Try wrong confirmations first in [data-wipe], then DELETE for planner data and DELETE TRACES for traces.

## How to get to it (user POV)

Open Settings at /#settings and Coach.

## Driving it with Playwright

Preconditions: [the J9 journey](../../../../verification/journeys/j9-settings.spec.mjs) provides a dedicated server with synthetic private text.

- **Run** `.claude/skills/verify-daybook/journey.sh J9` from the repository root.
- Change [data-setting] preferences and reload Coach. Compare #coach-model and traces before, during and after note consent.
- Try wrong confirmations first in [data-wipe], then DELETE for planner data and DELETE TRACES for traces.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J9/checks.json`.
- **Check the result**
  - Key status, prices and size, five models and three switches on disk, private note absent from all traces by default, shared only while opted in, 390px layout, separate typed confirmations, recovery copy and trace retention.

## Gotchas

Run only on the journey’s disposable server. Confirm the recovery copy survives trace deletion.
