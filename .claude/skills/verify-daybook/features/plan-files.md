# Transfer a plan

Download a plan or progress report, preview an import and merge or replace the saved plan.

## Sub-features

- `file-export` downloads JSON and Markdown.
- `file-merge` previews changes and avoids duplicates.
- `file-replace` requires confirmation and preserves a snapshot.

## How to get to it (user POV)

Open /#goals and use the plan file controls. After import, choose Plan to edit a pursuit.

## Driving it with Playwright

Preconditions: `.claude/skills/verify-daybook/journey.sh J13` creates a disposable roadmap with one goal, two milestones, three pursuits, two targets and two blocks.

- **Download.** Wait for the download event before clicking Export plan (JSON) or Progress report (.md). Inspect the daybook.plan/v1 counts and the report’s cumulative progress table.
- **Merge.** Use `#plan-import-file` to choose the JSON in the empty plan. Compare `#plan-import-preview` with the file. Click Merge into my plan. Re-export and compare except exportedAt. Import again and expect 10 already here, then Cancel.
- **Replace.** With an extra goal present, expand `.pf-replace summary`. Try replace then REPLACE in `#plan-replace-typed` with Replace my plan. Only uppercase succeeds. Check the extra goal survives in the snapshot and leaves the active plan.
- **Chooser survives repaint.** J13 holds the initial pursuits read while the native chooser is open, then releases the read and waits for a DOM repaint before choosing malformed JSON through the original chooser. The named prerequisite error must appear without Merge. This controls event ordering; do not replace it with a sleep or a longer assertion timeout.
- **Inspect.** Choose Markdown and check `[data-roadmap-text]` instead of a JSON preview. After the prerequisite import, choose `[data-view=plan]` and Edit on the imported pursuit. Its editor opens.

## Gotchas

Use disposable data only. A malformed prerequisite must show an error without a Merge button. Valid prerequisite chains must survive on disk.
