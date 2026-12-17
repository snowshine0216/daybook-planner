# Use daily briefs and weekly check-ins

Use Day in one or two tabs to use daily briefs and weekly check-ins.

## Sub-features

- `J7-start` Open before and after 06:00.
- `J7-finish` Use [data-action=brief-apply] and [data-action=brief-undo] on Sunday.

## How to get to it (user POV)

Open Day in one or two tabs.

## Driving it with Playwright

Preconditions: [the J7 journey](../../../../verification/journeys/j7-briefs.spec.mjs) provides the journey clock, weekly targets and brief recording.

- **Run** `.claude/skills/verify-daybook/journey.sh J7` from the repository root.
- Open before and after 06:00. Reload twice, click [data-action=brief-regen] and inspect evening and narrow two-tab states.
- Use [data-action=brief-apply] and [data-action=brief-undo] on Sunday. Retry an interrupted Apply on Monday.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J7/checks.json`.
- **Check the result**
  - None before 06:00.
  - After reloads exactly one `morning:<date>` record in `briefs.json` and one `brief.morning` trace.
  - Regenerate = a new call, same record.
  - The evening summary counts done today from the data.
  - The check-in shows done / target per goal and next week, writes nothing before Apply, Apply writes next week's target hours as pursuit blocks in `items.json`, Undo removes them, trace outcome applied → undone.
  - Two tabs make one claim and one generation and the other catches up when visible.
  - At 390px the brief wraps and the 20:00 task title stays above 21:00 in both tabs.
  - A second window's Apply adds nothing.
  - Monday shows last week's check-in without Regenerate.
  - Failed saves leave "Apply was interrupted" with Apply / Undo, Apply again ends with the same 4h.
  - D4: no note text in brief traces.

## Gotchas

A single visible card can hide duplicate generations. Compare claim records and trace counts.
