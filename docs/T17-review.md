# T17 independent review

A fresh reviewer inspected the planner at `e39e28d`, reproduced the four findings below and ran all 641 unit tests. The live model evaluation used that locked revision. The repairs change persistence, import and presentation only. The evaluation inputs, prompts, graders and model flows are unchanged.

| Priority | Reproduction and impact | Repair and regression coverage |
|---|---|---|
| High | Two Apply actions could add two tasks and leave only one in Undo. | Conditional chat writes persist a proposal claim and fixed task ids before saving. The Coach recovery tests and J5 cover competing actions. |
| High | A failed item removal marked Undo complete and hid the retry action. | Apply and Undo await task and chat saves. Failed Undo stays recoverable after reload. J5 retries and checks the task file. |
| Medium | A local rename could leave an imported pursuit pointing at a missing prerequisite. | Merge follows the full chain of remapped dependencies, and the preview uses distinct ids. J13 checks the saved links. |
| Medium | A string in the prerequisites field threw during validation. | Import rejects malformed lists with a named error before link traversal. J13 checks that Merge is unavailable. |

The reviewer confirmed all four original reproductions were fixed at `29809ca`. A second review found that a newly opened tab could undo an active Apply before the task write completed. At `aae2025` the reviewer confirmed that a shared Web Lock prevents this interleaving in same-origin tabs and reran J5 and nine focused tests. Removing the lock made the controlled J5 test fail. The lock cannot fence direct API writes, separate profiles, different origins or a server request already in flight when a tab closes.

During integration J14 exposed a Plan rendering crash after J13 imported a minimal pursuit. The list and editor now handle omitted resource links, and import rejects malformed resources. J13 opens the imported pursuit in the editor. The paired J13 and J14 run passed at the fix in `0268d22`.

## Other review axes

- **Structure and readability.** Chat persistence and proposal recovery have separate modules. The main Coach actions build context, send messages and connect those modules.
- **Privacy and security.** The reviewer checked the consent path, note-history exclusion, host and origin checks, static file boundaries and the gold locks. No additional defect was reproduced on these paths. This was not a dependency advisory audit.
- **Performance.** The import traversal uses a queue and visits each reachable row once. A regression test covers a chain of 2,000 pursuits. Reading all retained traces remains unbounded as the archive grows. No large-archive benchmark was performed.
