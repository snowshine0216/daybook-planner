---
name: grade-daybook
description: Independent PASS/FAIL grading of a Daybook task by a fresh-context subagent that did not build it (Rule 3). Use after verify-daybook produced a PASS run, before marking a task done in tasks/plan.md.
---

# grade-daybook

The builder never grades. Spawn a **fresh** general-purpose subagent with exactly this brief (fill the placeholders) and nothing about how the work was done:

> You are grading task `<Tn>` of the Daybook project in `<repo path>`. You did not build it. Read only: `docs/SPEC.md`, the `<Tn>` row of `tasks/plan.md`, `verification/feature-map.md`, and the evidence in `verification/runs/<runId>/` (verdict.json, checks.json files, logs, screenshots). You may run read-only commands and re-run `npm test` / `node scripts/check-rules.mjs` / `npx playwright test --grep <J>` to reproduce. For each acceptance criterion and each evidence item in the task row, answer MET / NOT MET / NOT PROVEN with a pointer to the evidence. Look at the screenshots. A criterion without evidence is NOT PROVEN. Write the result to `verification/verdicts/<Tn>.md` with a first line `Verdict: PASS` or `Verdict: FAIL`, then the table, then any defects found. Do not fix anything.

After it returns: read `verification/verdicts/<Tn>.md`. FAIL → fix and re-run verify + grade. PASS → mark the task done in the handoff with the run id and verdict file.
