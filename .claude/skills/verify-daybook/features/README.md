# Daybook verification map

Start with [Launch and Doctor](../SKILL.md). Use a fresh call per row. Each recipe names the entry points in its journey. Follow every listed path before claiming coverage. The fixture creates synthetic data. If a prerequisite is missing, fail the journey and record why under Gotchas. Keep action traces, step images and stored-state checks under the printed run directory, even on failure.

| User workflow | Command | What to compare |
|---|---|---|
| [Schedule and defer](tasks.md) | `.claude/skills/verify-daybook/journey.sh J0` | Day card and saved date, slot and reason |
| [Capture and find notes](notebook.md) | `.claude/skills/verify-daybook/journey.sh J4` | Notebook, Goals and Overview against saved links |
| [Review progress](overview.md) | `.claude/skills/verify-daybook/journey.sh J6` | Counts and filtered rows against files at desktop width, layout at 390px |
| [Transfer a plan](plan-files.md) | `.claude/skills/verify-daybook/journey.sh J13` | Downloads, preview, restored records and snapshot |

Maintain these recipes alongside [the full journey matrix](../../../../verification/feature-map.md), which maps task IDs to required checks and covers other paths such as Coach, roadmap generation, recurring schedules and Settings. Record the journey, entry point, command, evidence path and any untested paths in the report.
