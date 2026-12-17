# Schedule and defer a Day task

Put work on the timeline, move it and record why it slipped to tomorrow.

## Sub-features

- `day-add` parses a time and category.
- `day-drag` reschedules a card.
- `day-defer` moves the card with a reason.

## How to get to it (user POV)

Open /#day, use Add a task, then use the grip and Defer on the timeline card.

## Driving it with Playwright

Preconditions: `.claude/skills/verify-daybook/journey.sh J0` starts without a matching task and turns off proactive briefs.

- **Add.** Fill `#qa-title` with `Write the T0 journey @14 #work`. Click `#quick-add button[type=submit]`. Check the card and GET /api/data/items for an open work task at 14.
- **Move.** Drag its `.grip` to `[data-drop=slot][data-slot="16"]`. Check the new position and stored slot 16.
- **Defer.** Click the card’s `[data-action=defer]`, fill `#df-reason` with Low energy and submit `#defer-form`. The card leaves today. The saved date advances one day with slot 16 and one matching reason.

## Gotchas

A brief can shift the timeline during the drag. Use the journey’s locator bounds and stepped pointer movement.
