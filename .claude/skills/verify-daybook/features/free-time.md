# Schedule recurring work in free time

Use Settings, Day and Plan before Arrange to schedule recurring work in free time.

## Sub-features

- `J16-start` Save weekday windows, Holiday dates, cap and visible hours.
- `J16-finish` Check Day starts at 07:00.

## How to get to it (user POV)

Open Settings, Day and Plan before Arrange.

## Driving it with Playwright

Preconditions: [the J16 journey](../../../../verification/journeys/j16-freetime-recurring-plan.spec.mjs) provides the Holiday window and mixed habit recording.

- **Run** `.claude/skills/verify-daybook/journey.sh J16` from the repository root.
- Save weekday windows, Holiday dates, cap and visible hours. Reopen the range in Settings and via #arrange .ft-range-open in Plan.
- Check Day starts at 07:00. Use Understand, Save 3 pursuits, Arrange my week and accept the displayed blocks.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J16/checks.json`.
- **Check the result**
  - `availability.json` stores `"HH:MM"` `byDay` + `ranges[]` (in-place range edit leaves 1 range, no duplicate).
  - `settings.json` stores `display` (`7..23`).
  - Day starts at `07:00`.
  - Plan shows Free Time & clickable saved ranges before Arrange.
  - Intake produces 0 deadline warnings for recurring habits.
  - `items.json` has 30m/15m daily blocks on every matching day (distinct dates) + 2h video, all inside configured windows including the Holiday date range.

## Gotchas

A saved range must edit in place. Count distinct dates for each habit and verify Holiday blocks against the override.
