# Inspect and label model calls

Use Plan then Traces in Views to inspect and label model calls.

## Sub-features

- `J14-start` Compare [data-kpi=calls] and [data-kpi=cost-total] with the trace files.
- `J14-finish` Enter j14-wrong-day in #trace-label-input and Add label.

## How to get to it (user POV)

Open Plan then Traces in Views.

## Driving it with Playwright

Preconditions: [the J14 journey](../../../../verification/journeys/j14-traces.spec.mjs) provides a recorded Arrange my week request and disposable cases directory.

- **Run** `.claude/skills/verify-daybook/journey.sh J14` from the repository root.
- Compare [data-kpi=calls] and [data-kpi=cost-total] with the trace files. Open schedule.propose in #trace-list.
- Enter j14-wrong-day in #trace-label-input and Add label. Promote the case and export filtered JSONL.
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J14/checks.json`.
- **Check the result**
  - Count and total cost equal a script summing `data/traces/*.jsonl`.
  - Label on disk.

## Gotchas

Compare folded calls, not raw line count. Check the promoted input has no gold answer and the export round-trips.
