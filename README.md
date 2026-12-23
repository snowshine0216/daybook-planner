# daybook-planner
## LLM keys

Copy `.env.example` to `.env` (gitignored) and fill in the values yourself. `npm start`, `npm run eval`, `npm run verify`, `npm run traces`, `npm run brief` and `npm run e2e` load it automatically. A variable already set in your shell wins over `.env`. Without a `.env`, everything that needs no LLM still runs (replay mode).

## Briefs

Opening the app after 06:00 writes the morning brief (once a day), after 21:00 the evening summary, and on Sundays a check-in that proposes next week's blocks for you to apply. From a terminal or cron: `npm run brief -- --kind morning|evening|weekly` (`--force` to write it again).

## Settings

Open Settings on the local server to choose a default model for task intake, scheduling, roadmap breakdown, coaching and briefs. The brief command uses the saved default unless you supply `--model`. Morning, evening and Sunday reminders can be switched off independently. Existing cards stay available.

Note sharing starts off. Turning it on sends the coach excerpts of up to 40 recent notes, up to 300 characters each. Those requests are recorded in local traces. Turning it off excludes note context and prior note-based replies from new requests. It cannot recall information already sent. Text you enter directly in chat is always part of the request.

Settings shows key presence, configured token prices and trace storage. Costs use the configured price table and provider usage. They can differ from the provider invoice.

Before resetting, finish ongoing requests and close other planner tabs or running brief commands. Type `DELETE` to reset planner collections, including preferences. A copy is saved in `data/trash/delete-…/`. Traces remain until you separately type `DELETE TRACES`. Neither action removes backups or previously exported files.

## Coach recovery

If a save is interrupted, reopen the chat and use the proposal's Apply or Undo button to finish. Keep the planner open at one address in one browser profile. Coach Apply and Undo require Web Locks. Tabs at different addresses or in different profiles do not share these locks.

For the hosted instance, see the [VPS operating procedure](docs/daybook-vps-sop.md).
