# daybook-planner
## LLM keys

Copy `.env.example` to `.env` (gitignored) and fill in the values yourself. `npm start`, `npm run eval`, `npm run verify`, `npm run traces`, `npm run brief` and `npm run e2e` load it automatically. A variable already set in your shell wins over `.env`. Without a `.env`, everything that needs no LLM still runs (replay mode).

## Briefs

Opening the app after 06:00 writes the morning brief (once a day), after 21:00 the evening summary, and on Sundays a check-in that proposes next week's blocks for you to apply. From a terminal or cron: `npm run brief -- --kind morning|evening|weekly` (`--force` to write it again).
