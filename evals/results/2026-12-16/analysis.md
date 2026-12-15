# Error analysis: eval run 2026-12-16 (commit `af467ea`)

288 runs (48 cases × qwen3.8-flash, deepseek-flash × 3 repeats), plus 61 judge calls. The run cost ¥2.04 (from traces) and took 67 min of wall time. `report.md` was re-rendered by later report code (it says so): timed-out runs now show as cost unknown instead of ¥0, and the price band is stated. The pool's round-robin lanes pinned one model per lane, so slow qwen calls set the pace; it is fixed in `efdf7e3`. `report.md` was regenerated afterwards (`--report-only`) to add the call-error column; the rows are unchanged.

## What the numbers say

| Suite | Finding | Kind |
|---|---|---|
| schedule | Both models end at 100% after the app's repair round. Raw: deepseek 99%, qwen 90% (7 of the 8 repairs were qwen). Infeasible weeks are reported honestly every time. deepseek is about 6× faster (p50 3.5 s vs 21.4 s) and cheaper per run (¥0.0047 vs ¥0.0072), **but every deepseek call ran off-peak** (03:05–04:12 Beijing). At peak rates (2×) deepseek schedule is about ¥0.0094/run, more than qwen. | model result |
| breakdown | **qwen timed out on 30 of its 56 calls** (the gateway limit is 60 s, with one retry). That is 54% call errors and most of its fails. The app uses the same limit, so a qwen breakdown in the app would often fail the same way. | **app finding** |
| breakdown | Most remaining fails (both models) are **near misses on the monthly budget**: the model fills a month with whole hours ≈ budget × 4.3 weeks, rounded up ("9h needs 2h/week, budget is 2h/week, over by 0.2h"). The repair round often fails to fix them. | model + rule design |
| breakdown | 3 repairs were rightly rejected by the guard (they cut effort by 1h: "400h → 396h"). | guard works |
| intake | Both models fail the **same** checks in 3 of 3 repeats. In each case the **gold is arguable**: "before Christmas" → models say 12-24, gold says 12-25; "SQL 窗口函数练习", "复习 asyncio" and "public speaking" → models say `practice`, gold says `skill`. | **gold issue** |
| judge | Scores are 4.6–5.0 everywhere. The judge does not separate the models on quality; it is useful only once Snow's labels show it agrees. | secondary |

## Decisions for Snow (gold and rules are ask-first)

1. **Intake gold:** should "before Christmas" accept 12-24 as well as 12-25, and should kind `skill` vs `practice` be one family for practice-like goals? A yes means a gold change plus a grader change, in their own commit (not with app code). With both fixed, intake would be 35/36 (97%) for each model, computed from `results.json`; the one real fail per model is an invented deadline for makemore (i08).
2. **Monthly budget near misses:** (A, recommended) put each month's whole-hour budget in the breakdown prompt so the model stays under. The check stays strict and the effect is measurable on the next run. Or (B) give the month check a tolerance (for example ≤ 0.5h). That is a change to app behaviour.
3. **qwen breakdown timeouts:** (A, recommended) keep deepseek-flash as the breakdown default and raise the breakdown timeout to 180 s, so a user who picks qwen does not hit the limit. Or (B) offer qwen-nothink for breakdown (to be measured in T17).

4. **Grader independence (T10 grade S1):** the graders reuse the app's validators, so a validator bug cannot show up in the evals, and the locked schedule gold (`feasible`, `greedyShortHours`) is never read. (A, recommended) the schedule grader also checks the locked gold (a feasible case leaves nothing unscheduled; an infeasible one reports a shortfall above 0 and no larger than the locked rule-based shortfall), and the grader's app imports are added to the lock. (B) Write an independent checker in `evals/graders` with no app imports (more work, fully independent). Either is a grader change in its own commit.
5. **Daily cap (SPEC §15, flagged for this checkpoint):** "Max hours a day" counts every pursuit hour that day, including blocks already done or passed today. The alternative is "hours still to do".
6. **Calibration:** label the 6 files in `evals/calibration/` (`human.scores`, 1–5). The judge's scores are in `evals/calibration/judge/`: read them only after labelling. They are the weakest judged answers, so they show whether the judge catches weak work.

## Gaps

- The cost of a timed-out qwen call is unknown: the trace has no usage, but DashScope may bill the tokens it produced before the abort. `report.md` counts these 16 runs as cost unknown, and the ¥2.04 total is a lower bound.
- The judge–human agreement is not known until Snow labels the 6 files in `evals/calibration/`.
- qwen-nothink is not in this run (the T17 full run includes it).
