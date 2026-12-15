---
name: verify-daybook
description: Prove a Daybook task works the way a user would use it (Rule 1 + 2). Use before closing any task in tasks/plan.md, after any UI or data change, or when asked to "verify" Daybook. Runs rules, unit tests and Playwright journeys against the real server and writes verification/runs/<runId>/verdict.json.
---

# verify-daybook

1. `source ~/.nvm/nvm.sh && npm run verify -- --task <Tn>` (add `-- --grep J<n>` to run one journey while iterating; the closing run must be the full suite).
2. Read `verification/runs/<runId>/verdict.json`. FAIL → open the `<step>.log` or `<J>/checks.json`, fix the cause (use `debugging-and-error-recovery`), rerun. Never edit a check to make it pass.
3. Look at the step screenshots in `verification/runs/<runId>/<J>/` yourself. A green check with a broken-looking screen is a FAIL.
4. Exploratory pass: open the app (`npm start`, http://127.0.0.1:4317) and try the feature as a user would, including one thing the journey does not cover. If you find a new path worth keeping, add it to `verification/feature-map.md` and as a journey.
5. A task's journey must assert on stored data (disk / localStorage), not only on the DOM.
6. Hand the run id to `grade-daybook`. Do not grade your own work.
