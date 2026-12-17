# Capture and find notes

Save thoughts and retrieve them through the work they describe.

## Sub-features

- `note-capture` saves kind, tags and optional links.
- `note-find` filters and relinks notes.
- `note-rollup` shows related notes across views.

## How to get to it (user POV)

Use Capture a note on Day. Choose Notebook or open the old /#journal bookmark. Check Goals and Overview too.

## Driving it with Playwright

Preconditions: `.claude/skills/verify-daybook/journey.sh J4` supplies Thesis, its pursuit and a task.

- **Capture.** Fill `#cap-text`, choose learning in `#cap-kind`, select Thesis in `#cap-link` and click Save note. Repeat for a pursuit question and an unlinked thought. Check notes.json and the reset to Thought with no link.
- **Find.** Click `[data-view=notebook]`. Expect 3 of 3 notes. Click `[data-action=note-kind][data-kind=learning]`, clear the kind, then select Thesis and Not linked in `#notebook-link`. Only the thought remains for Not linked.
- **Relink.** Edit the thought, choose learning and the task in `select[name=link]`, then Save. Check the saved task link, Notes (3) in Goals after reload, Notebook at /#journal and the Thesis learning in Overview via `#ov-goal`.

## Gotchas

Test Not linked before editing. The last unlinked note disappears from that filter once attached to a task.
