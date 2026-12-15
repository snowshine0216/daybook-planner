# Breakdown re-run on `breakdown@3` (commit `11da06f`): both models × 3

`breakdown@3` adds one rule to `@2`: hours the user wrote win over the monthly cap, and are never cut to fit.

| Model | First run | `@2` (2026-12-16-2) | `@3` (this run) |
|---|---|---|---|
| deepseek-flash | 53% | 86% | **100%**, p50 4.6 s, ¥0.0083/run |
| qwen3.8-flash | 42% (54% call errors) | 89% | **97%**, p50 53 s, p95 324 s, ¥0.0179/run |
| infeasible honest (b04, b09) | 100% / 67% | 50% | **100%** both |

The one qwen fail is b08 (markdown dates): a month just over budget on the first answer. 2 qwen runs had an attempt time out at 180 s and succeed on the retry, so their cost is unknown (the ¥1.06 total is a lower bound). deepseek remains the better breakdown default: it is faster (≈ 11×), cheaper (off-peak band) and now at 100%.
