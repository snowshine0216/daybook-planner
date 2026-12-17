---
name: grade-daybook
description: Independently grade Daybook after full verification. Required before task closure. Check task criteria, all mapped journey evidence, screenshots and the exact verified revision.
---

# Grade Daybook

The builder must never grade their own work. After a clean full verification PASS, dispatch a fresh-context reviewer who did not implement the task. Give only the repository path, task ID, run ID, full commit and these grading instructions. If independent review is unavailable, leave the task open. Never reuse a historical PASS.

## Independent review

Read the applicable task row in tasks/plan.md or tasks/plan-scheduling-v2.md (corrections use verification/corrections.md), its spec, verification/feature-map.md and verification/runs/<runId>/. Use read-only inspection of task deliverables where needed. Do not modify code, tests or evidence.

1. Reject a dirty, partial, stale, skipped or failed run. Compare verdict.json with the task, run ID and current full Git commit. Inspect rules.log, unit.log, e2e.log and playwright.json.
2. Account for every map ID including suffixes. Check named assertions, screenshots and persistence evidence. Inspect relevant desktop and narrow screens. Compare each acceptance criterion and required artifact against direct evidence. Missing evidence is NOT PROVEN. Broken visuals fail even when checks pass.
3. Write only verification/verdicts/<task>.md. Start with these exact five lines, substituting actual values. Use FAIL for any unmet or unproven requirement. Attest independence only if true.

```text
Verdict: PASS
Task: <task>
Run: <runId>
Commit: <full Git commit>
Independent: yes
```

Follow with a Markdown table headed `| Criterion | Result | Evidence |`. Use one row per requirement with `MET`, `NOT MET` or `NOT PROVEN` in the second column and a specific evidence path in the third. List defects and limitations after the table.

## Completion

The coordinator reads the report and runs `npm run complete -- VFY <runId>` with the actual task and run ID before recording completion or committing the grade. Require exit zero. If review fails, fix the cause and repeat full verification and fresh review. The command checks evidence and the recorded attestation. Reviewer independence must be enforced by the coordinator.
