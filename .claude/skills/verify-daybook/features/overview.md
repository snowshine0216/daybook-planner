# Review progress

Overview brings together goal pace, upcoming tasks and notes. A change on Day should update the totals.

## Sub-features

- `ov-filter` searches tasks and notes across goal groups.
- `ov-pace` compares progress with Goals.
- `ov-done` reflects completion on Day.

## How to get to it (user POV)

Open /#overview directly or choose Overview from Day. Select a goal in the table to open Goals.

## Driving it with Playwright

Preconditions: `.claude/skills/verify-daybook/journey.sh J6` sets Wednesday 16 December 2026 with two goals, four pursuits, 14 tasks and eight notes.

- **Filter.** Open /#overview. Select No goal in `#ov-goal`, then Thesis. Try `draft` in `#ov-q` and vary `#ov-status` and `#ov-when`. Compare row IDs and counts in `#ov-task-count` and `#ov-note-count` with items.json and notes.json.
- **Compare.** Click `[data-action=ov-goal][data-goal=j6-spanish]`. Verify Goals opens and both views agree on pace.
- **Complete.** Choose Day, click `[data-action=toggle]` on “Outline section 2”, then `[data-view=overview]`. Compare updated tiles with saved hours and week targets. Reload at 390×844 and inspect filters and dates for clipping.

## Gotchas

No goal includes tasks and notes under a pursuit with no goal. The task status filter does not filter notes.
