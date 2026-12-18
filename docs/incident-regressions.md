# Reviewed schedule incident regressions

Use `npm run trace:to-test -- <call-id> --trace-dir <local-traces-dir> --out-dir <review-dir>`.
This is offline: it never calls a provider, loads keys, edits gold, or exports the raw
request/response. Use a call ID (`tr_…`), since a pipeline ID may name multiple calls.
The CLI folds all append-only trace and outcome records before selecting a call.
It requires a `schedule.propose` or `schedule.repair` call with a recorded validator
violation and a JSON schedule response. Unsupported or malformed input fails closed.

The fixture contains only scheduler fields: dates, finite numbers, enumerations,
and synthetic `pN`/`rN` identifiers. Unknown references become `uN` identifiers so
unknown-pursuit regressions retain their meaning. Availability, ranges, busy times,
pins, planned totals, prerequisites, and unscheduled minutes are reconstructed;
titles, notes, transcripts, reasoning, labels and unscheduled reasons are omitted.
Unknown fields in an already sanitized fixture are rejected recursively.

Review the serialized JSON and the expected violation, then copy the reviewed JSON
to `verification/incidents/` and commit it with its regression repair. `npm test`
automatically loads every JSON in that directory and checks its canonical ID and
that the real validator detects the expected violation. No gold update is needed.
Duplicate promotions reuse identical content; conflicting or partial existing
files fail and require review instead of silently overwriting evidence.

`DAYBOOK_INCIDENT_CAPTURE=0` disables promotion before reading traces or creating
output. The gateway still records its ordinary local traces and planner behavior
continues unchanged. This switch controls incident fixture promotion only.

Provider replay JSON under `verification/journeys/replay/` is a separate, manually
reviewed mechanism. Its protocol envelope rejects nested unknown fields, including
`body.rawTranscript` and extra message fields. Its message content intentionally
contains synthetic prose and cannot be certified private-data-free by a parser.
Never copy raw provider responses into these files. Schedule incidents use the
structural sanitizer above instead.

Focused proof: `node --test tests/server/incident*.test.mjs tests/server/replay*.test.mjs`.
The gateway test drives the real arrange pipeline, gateway, append-only trace store,
outcome updates, CLI, deduplication and replay with a synthetic offline provider.
