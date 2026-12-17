# Browse the month

Use the calendar to edit a scheduled task and open its date in Day.

## Sub-features

- `month-edit` changes the title without moving the task.
- `month-day` opens a calendar date on a narrow screen.

## How to get to it (user POV)

From Day, choose Month. Select a task chip to edit it or a date number to open Day.

## Driving it with Playwright

Preconditions: `.claude/skills/verify-daybook/journey.sh J17` sets the browser to December 16, 2026.

- **Add** Library return @10 #life with `#qa-title` and submit Quick Add.
- **Edit** the chip in the Month calendar grid under `.mcell.today`. Set `#ed-title` to Monthly library visit and save. Check items.json still records December 16 at 10 and reload to confirm the chip.
- **Open** the date with `.mcell.today [data-action=open-day]` at 390×844. Compare the resulting Day card ID with the saved record.

## Gotchas

At narrow widths the calendar can show dots in place of task labels. Edit at desktop width before changing the viewport.
