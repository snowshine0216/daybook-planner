# Nine-cell grid, period review, Recall, conflict merge and privacy (J20)

## Sub-features
- Customizable 9-cell journal (`九宫格`) with 对标 custom standards and explicit default layout save (`settings.json`).
- Weekly `阶段回顾` persistence alongside Quick and daily entries.
- Recall search jumping directly to the matching Reflect section while excluding canned tips.
- Two-tab stale save conflict detection (`.rf-alert`) and draft-preserving merge retry.
- Privacy invariant across plan JSON download, Markdown progress report, and Coach replay traces with Notebook sharing both off and on, plus `390x844` mobile layout.

## How to get to it (user POV)
- Open Review (`#review`), switch between Day (`九宫格` / `Reflect · 每日反思` / `Quick`) and Week (`阶段回顾`), search in Recall, and export plans on Goals or chat in Coach.

## Driving it with Playwright
Run `.claude/skills/verify-daybook/journey.sh J20` (`verification/journeys/j20-reflect-grid-privacy.spec.mjs`).

## Gotchas
- Uses an isolated disposable server with `DAYBOOK_LLM_REPLAY` pointing to `j5-coach.json` so privacy is checked with zero live provider calls.
- Private markers must be verified both as present on disk (`items.json` / `reviews.json`) and absent from exports and traces.
