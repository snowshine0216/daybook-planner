# Daybook publication gate

## Local workflow

Use Node 24, system Chrome, the locked npm dependencies and an authenticated Codex CLI supporting ephemeral read-only execution. In a new trusted clone run `npm run hooks` once. Commit implementation work on a feature branch. Run `npm run gate -- GATE` with the registered task ID in place of GATE. Intermediate commits are allowed. Keep other work out of the checkout.

The command follows verify-daybook with isolated storage and provider replay. It passes the task, run and implementation SHA to a new read-only Codex process following grade-daybook. This uses the signed-in account and can consume model quota. Inspect verification/runs/<runId>/grade.md for rejected work. Fix the cause and run again. A failed or missing grader blocks signing.

On success the command checks the reviewer table against every journey, signs the exact report, checks completion, commits only verification/verdicts/<task>.md and checks again. Keep the final grade commit intact. Any new implementation commit, rebase, squash or changed grade requires a fresh run. A pre-push hook checks every outgoing non-deletion ref against the checked-out tip and local run. Recheck with `npm run complete -- GATE <runId>`. A clone without the local evidence must rerun on an authorized grading machine.

## Trust and key management

The signing machine stores an Ed25519 key outside the worktree in the Git common directory. Never copy private keys into the repo, Actions, artifacts or command arguments. For initial setup only, run `node scripts/init-grade-key.mjs` on the designated trusted machine. It refuses to replace an existing key. The owner registers the public part with `gh variable set DAYBOOK_GRADE_PUBLIC_KEY < "$(git rev-parse --git-common-dir)/daybook-grade.pem.pub"`. For rotation use a fresh trusted checkout, replace the public variable and regrade pending PRs. Never run untrusted branch code on the signing machine.

A signature identifies the signing key. Anyone able to read that key or reconfigure repository administration can circumvent local controls. A Git hook alone can be skipped. Keep the owner's GitHub approval session and administrative credentials separate from future automation. Agents must never approve their own environment, change protection or rotate the trust key to pass a check.

## Remote workflow

GitHub Actions checks the PR head against the signed report and independently runs the full suite in Chrome without a model key. Check the uploaded evidence, the grade and the policy diff in the job summary. Inspect changes to the workflow itself, grading scripts, tests, skills, dependencies, hooks and CODEOWNERS before approving. Decline changes that suppress checks or change the trust boundary without separate authorization.

The daybook-approval environment requires snowshine0216. Self-review is enabled for this single-owner project and administrator bypass is disabled. Only the owner should click Review deployments after both checks pass. The approval job runs no project code and publishes nothing. Merging remains a separate human decision. CODEOWNERS identifies sensitive paths. The manual environment review is the independent GitHub decision, including changes to the workflow itself.

The active main ruleset is mirrored in .github/daybook-rules.json. Require a PR, a current branch, all three GitHub Actions checks, a successful approval environment and resolved review threads. No bypass actors. Verify with `gh api repos/{owner}/{repo}/rules/branches/main` and `gh api repos/{owner}/{repo}/environments/daybook-approval`. For recovery, restore the last trusted workflow on a work branch and regrade. If a broken rule prevents repair, the owner must explicitly authorize any temporary ruleset change and reinstate protection before normal merges.
