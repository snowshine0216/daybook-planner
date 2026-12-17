# Compare pace across views

Use morning brief on Day, Goals and Overview to compare pace across views.

## Sub-features

- `J8-start` Inspect [data-pace] on the morning brief.
- `J8-finish` Choose [data-view=goals] then [data-view=overview] and compare the same goal.

## How to get to it (user POV)

Open morning brief on Day, Goals and Overview.

## Driving it with Playwright

Preconditions: [the J8 journey](../../../../verification/journeys/j8-behind-pace.spec.mjs) provides Wednesday with 4h and 3h targets and 3h done.

- **Run** `.claude/skills/verify-daybook/journey.sh J8` from the repository root.
- Inspect [data-pace] on the morning brief.
- Choose [data-view=goals] then [data-view=overview] and compare the same goal.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J8/checks.json`.
- **Check the result**
  - "behind 2h" in the brief chip, Goals and Overview.
  - Every number in the brief text is one the spec counts from the files (done 3, expected 4.9, gap 2, the 19:00 block).
  - `briefs.json` facts equal those numbers, checks passed.

## Gotchas

Use the fixture clock and independent expected hours. A matching rounded chip alone is insufficient.
