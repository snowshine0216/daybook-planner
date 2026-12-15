# Error analysis: eval run 2026-12-16 (commit `af467ea`)

288 runs (48 cases × qwen3.8-flash, deepseek-flash × 3 repeats), plus 61 judge calls. The run cost ¥2.04 (from traces) and took 67 min of wall time. The pool's round-robin lanes pinned one model per lane, so slow qwen calls set the pace; it is fixed in `efdf7e3`. `report.md` was regenerated afterwards (`--report-only`) to add the call-error column; the rows are unchanged.

## What the numbers say

| Suite | Finding | Kind |
|---|---|---|
| schedule | Both models end at 100% after the app's repair round. Raw: deepseek 99%, qwen 90% (7 of the 8 repairs were qwen). Infeasible weeks are reported honestly every time. deepseek is about 6× faster (p50 3.5 s vs 21.4 s) and cheaper per run (¥0.0047 vs ¥0.0072). | model result |
| breakdown | **qwen timed out on 30 of its 56 calls** (the gateway limit is 60 s, with one retry). That is 54% call errors and most of its fails. The app uses the same limit, so a qwen breakdown in the app would often fail the same way. | **app finding** |
| breakdown | Most remaining fails (both models) are **near misses on the monthly budget**: the model fills a month with whole hours ≈ budget × 4.3 weeks, rounded up ("9h needs 2h/week, budget is 2h/week, over by 0.2h"). The repair round often fails to fix them. | model + rule design |
| breakdown | 3 repairs were rightly rejected by the guard (they cut effort by 1h: "400h → 396h"). | guard works |
| intake | Both models fail the **same** checks in 3 of 3 repeats. In each case the **gold is arguable**: "before Christmas" → models say 12-24, gold says 12-25; "SQL 窗口函数练习", "复习 asyncio" and "public speaking" → models say `practice`, gold says `skill`. | **gold issue** |
| judge | Scores are 4.6–5.0 everywhere. The judge does not separate the models on quality; it is useful only once Snow's labels show it agrees. | secondary |

## Decisions for Snow (gold and rules are ask-first)

1. **Intake gold:** should "before Christmas" accept 12-24 as well as 12-25, and should kind `skill` vs `practice` be one family for practice-like goals? A yes means a gold change plus a grader change, in their own commit (not with app code). With both fixed, intake would be 35/36 (97%) for each model, computed from `results.json`; the one real fail per model is an invented deadline for makemore (i08).
2. **Monthly budget near misses:** (A, recommended) put each month's whole-hour budget in the breakdown prompt so the model stays under. The check stays strict and the effect is measurable on the next run. Or (B) give the month check a tolerance (for example ≤ 0.5h). That is a change to app behaviour.
3. **qwen breakdown timeouts:** (A, recommended) keep deepseek-flash as the breakdown default and raise the breakdown timeout to 180 s, so a user who picks qwen does not hit the limit. Or (B) offer qwen-nothink for breakdown (to be measured in T17).

## Gaps

- The cost of a timed-out qwen call is unknown: the trace has no usage, so it shows ¥0, but DashScope may bill the tokens it produced before the abort. The ¥2.04 total is a lower bound for qwen.
- The judge–human agreement is not known until Snow labels the 6 files in `evals/calibration/`.
- qwen-nothink is not in this run (the T17 full run includes it).
