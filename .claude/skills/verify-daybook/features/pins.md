# Preserve a pinned block

Use Plan after Arrange my week, then Week at /#week to preserve a pinned block.

## Sub-features

- `J11-start` Move the first .wp-block and choose Regenerate (keeps 1 pinned).
- `J11-finish` Accept and drag the saved card to another .wcol[data-drop=day].

## How to get to it (user POV)

Open Plan after Arrange my week, then Week at /#week.

## Driving it with Playwright

Preconditions: [the J11 journey](../../../../verification/journeys/j11-regenerate-keeps-pin.spec.mjs) provides the regeneration recording and a free target cell.

- **Run** `.claude/skills/verify-daybook/journey.sh J11` from the repository root.
- Move the first .wp-block and choose Regenerate (keeps 1 pinned). Inspect #arrange-source.
- Accept and drag the saved card to another .wcol[data-drop=day].
- **Follow the trace** from the first action through the final step above. Compare the step screenshots with `J11/checks.json`.
- **Check the result**
  - Pinned block unchanged in the proposal and in the request sent.
  - Stored pinned.
  - Still drags in Week.

## Gotchas

Check the outbound proposal request too. An unchanged final position alone cannot establish pinning.
