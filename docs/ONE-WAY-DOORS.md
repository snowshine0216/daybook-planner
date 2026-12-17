# One-way doors (Rule 4)

Only actions that can't be undone ask for human confirmation. Everything else is undoable and relies on automated checks.

## In the app (enforced in code, each with a test)

| Door | Guard | Test |
|---|---|---|
| Delete all data | typed `DELETE`; server rejects bulk delete without a confirm token; final snapshot to `data/trash/` | T1 and T16 server tests, J9 |
| Import → replace everything | typed `REPLACE`; snapshot first; server rejects replace without the token | T8 server test, J13 |
| Delete traces | typed `DELETE TRACES` separately from planner reset | T16 server tests, J9 |
| Send note text to an LLM provider | Settings opt-in, default OFF; context omits notes and note-based chat history when off, server checks stored consent before forwarding coach notes | T12 unit test, J9 (asserted on `data/traces`) |
| LLM deletes data | impossible: proposal schema has no `delete` op | T12 unit test |
| LLM moves a pinned block | validator flags it; the proposal is repaired or replaced by the greedy fallback | T3 unit test, J11 |

## For agents working in this repo

Ask Snow first: `git push`, opening/merging a PR, publishing anything, deleting or overwriting `data/`, changing eval gold, adding a dependency, enabling notes-to-LLM by default. Never: commit `data/` or keys.

Undoable (no confirmation): moving, adding, accepting a plan, merge-import, editing goals, applying a coach proposal.
