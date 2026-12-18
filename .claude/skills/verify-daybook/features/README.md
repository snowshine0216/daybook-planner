# Daybook verification map

Start with [Launch and Doctor](../SKILL.md). Use a fresh call per row. Each recipe names the entry points in its journey. Follow every listed path before claiming coverage. The fixture creates synthetic data. If a prerequisite is missing, fail the journey and record why under Gotchas. Keep action traces, step images and stored-state checks under the printed run directory, even on failure.

| User workflow | Command | Evidence or task ID |
|---|---|---|
| [Schedule and defer](tasks.md) | `.claude/skills/verify-daybook/journey.sh J0` | Day card and saved date, slot and reason |
| [Capture and find notes](notebook.md) | `.claude/skills/verify-daybook/journey.sh J4` | Notebook, Goals and Overview against saved links |
| [Review progress](overview.md) | `.claude/skills/verify-daybook/journey.sh J6` | Counts and filtered rows against files at desktop width, layout at 390px |
| [Transfer a plan](plan-files.md) | `.claude/skills/verify-daybook/journey.sh J13` | Downloads, preview, restored records and snapshot |
| [Recover saved tasks](restart.md) | `.claude/skills/verify-daybook/journey.sh J1` | T1 |
| [Turn goals into pursuits](intake.md) | `.claude/skills/verify-daybook/journey.sh J2` | T4 |
| [Arrange a week](arrange.md) | `.claude/skills/verify-daybook/journey.sh J3` | T5 |
| [Review Coach proposals](coach.md) | `.claude/skills/verify-daybook/journey.sh J5` | T12 |
| [Use daily briefs and weekly check-ins](briefs.md) | `.claude/skills/verify-daybook/journey.sh J7` | T14 |
| [Compare pace across views](pace.md) | `.claude/skills/verify-daybook/journey.sh J8` | T14 |
| [Control preferences and privacy](settings.md) | `.claude/skills/verify-daybook/journey.sh J9` | T16 |
| [Edit proposed blocks](week-edit.md) | `.claude/skills/verify-daybook/journey.sh J10` | T6 |
| [Edit a narrow week by keyboard](week-keyboard.md) | `.claude/skills/verify-daybook/journey.sh J10b` | T6 |
| [Preserve a pinned block](pins.md) | `.claude/skills/verify-daybook/journey.sh J11` | T6 |
| [Break down a roadmap](roadmap.md) | `.claude/skills/verify-daybook/journey.sh J12` | T7 |
| [Keep original roadmap constraints](roadmap-guard.md) | `.claude/skills/verify-daybook/journey.sh J12b` | T7 re-grade |
| [Inspect and label model calls](traces.md) | `.claude/skills/verify-daybook/journey.sh J14` | T9 |
| [Schedule minutes and repeat tasks](repeat.md) | `.claude/skills/verify-daybook/journey.sh J15` | V2-1, V2-4 |
| [Schedule recurring work in free time](free-time.md) | `.claude/skills/verify-daybook/journey.sh J16` | V2-2, V2-3, C7 |
| [Browse the month](month.md) | `.claude/skills/verify-daybook/journey.sh J17` | VFY |
| [Reflect and recall](review.md) | `.claude/skills/verify-daybook/journey.sh J18` | VFY |
| [Daily completion summary and Reflect](reflect-daily.md) | `.claude/skills/verify-daybook/journey.sh J19` | REFLECT |
| [Nine-cell grid, period review, conflict and privacy](reflect-grid-retro.md) | `.claude/skills/verify-daybook/journey.sh J20` | REFLECT |

Maintain these recipes alongside [the full journey matrix](../../../../verification/feature-map.md), which maps task IDs to required checks and covers other paths such as Coach, roadmap generation, recurring schedules and Settings. Record the journey, entry point, command, evidence path and any untested paths in the report.
