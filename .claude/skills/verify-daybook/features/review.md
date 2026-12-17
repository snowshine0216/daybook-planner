# Reflect and recall

Save separate reflections for the day, week and month, then find a reflection by its text.

## Sub-features

- `review-period` preserves wins, blockers and focus separately for each period.
- `review-recall` takes a search result back to its day.

## How to get to it (user POV)

Open /#review. Use the Review period buttons and the Recall search below the reflection form.

## Driving it with Playwright

Preconditions: `.claude/skills/verify-daybook/journey.sh J18` fixes the date to December 16 in disposable data.

- **Save** each period using `[data-action=review-kind]`. Fill wins, blockers and focus with distinct period-specific text and click Save reflection. Check the three records in reviews.json.
- **Reload** and revisit all three periods. Each field must show its own saved value.
- **Search** for Library-day in `#recall-q`. Require exactly one `.rv-recall .hit` dated December 16. Click it and verify Day opens on that date.

## Gotchas

The first save creates reviews.json asynchronously. Wait for the persisted record before switching periods. Recall searches across periods.
