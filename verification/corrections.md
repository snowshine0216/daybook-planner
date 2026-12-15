# Corrections ledger (Rule 5)

Every correction from Snow becomes a deterministic check. `npm run check` runs all of them.

| Id | Date | Mistake | Check |
|---|---|---|---|
| C1 | 2026-12-15 | Spec and task list were put at the repo root; they belong in `docs/` and `tasks/` | `docs-placement` rule in `scripts/rules.mjs` (test: `tests/scripts/rules.test.mjs`) |
| C2 | 2026-12-15 | Agent rules must have one source of truth: `AGENTS.md` only points to `CLAUDE.md` | `agents-pointer` rule in `scripts/rules.mjs` |
