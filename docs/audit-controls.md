# TRUST repair controls

Run `npm run check:fast`, `npm run mutate`, then `E2E_LIVE=0 npm run verify -- --task TRUST` in a clean checkout with a temporary data directory. Use the current Node 24 runtime. Stop all older writers before adopting the [writer protocol](writer-audit-repair.md). Use only reviewed, sanitized [incident fixtures](incident-regressions.md).

The acceptance registry in `tasks/plan.md` is authoritative. A TRUST grade uses exactly one three-column row per registered ID and one per mapped journey. Start the first cell with the exact ID alone, optionally followed by a spaced em dash and a description. Cite exact relative filenames in column three. Use `verdict.json` for gate evidence and `J5/checks.json` for the J5 journey. The verifier rejects missing, extra or duplicate rows, combined IDs and fictional path prefixes. Completion checks all five stage logs, results, rule executions and browser artifacts. An older signed verdict covers its original candidate only.

A test failure counts as a mutation kill only when the same selected tests pass in an unmodified disposable copy and the registered witness fails with an assertion on the mutant. A crash, skipped case or unrelated failure cannot substitute. C9–C16 in the corrections ledger list the regression identities.
