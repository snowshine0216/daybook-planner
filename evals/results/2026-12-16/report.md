# Eval report 2026-12-16

Commit `af467ea` · gold lock: ok · models: qwen3.8-flash, deepseek-flash · repeats: 3
Runs: 288 of 288 · spent ¥2.04 (from traces, incl. judge) · wall time 4037.8 s

## Results per suite × model

Raw = the first answer passes the grader; final = after the app's repair round (a fallback counts as a fail). JSON valid counts answers that came back; call errors are timeouts and HTTP errors (each retried once). Stable = cases with the same final verdict in every repeat.

| Suite | Model | Runs | Raw pass | Final pass | Fallback | Infeasible honest | JSON valid | Call errors | p50 s | p95 s | Tokens/run | ¥/run | ¥ suite | Stable |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| breakdown | deepseek-flash | 36 | 50% | 53% | 0% | 100% | 100% | 0% | 7.0 | 44.4 | 4890 | ¥0.0156 | ¥0.560 | 58% |
| breakdown | qwen3.8-flash | 36 | 39% | 42% | 0% | 67% | 100% | 54% | 71.0 | 240.0 | 2964 | ¥0.0071 | ¥0.256 | 58% |
| intake | deepseek-flash | 36 | 78% | 78% | 0% | – | 100% | 0% | 1.3 | 4.5 | 790 | ¥0.0020 | ¥0.073 | 92% |
| intake | qwen3.8-flash | 36 | 78% | 78% | 0% | – | 100% | 0% | 5.5 | 39.9 | 1195 | ¥0.0026 | ¥0.092 | 83% |
| schedule | deepseek-flash | 72 | 99% | 100% | 0% | 100% | 100% | 0% | 3.5 | 7.5 | 1751 | ¥0.0047 | ¥0.340 | 100% |
| schedule | qwen3.8-flash | 72 | 90% | 100% | 0% | 100% | 100% | 0% | 21.4 | 63.5 | 3198 | ¥0.0072 | ¥0.521 | 100% |

## Most common problems (failed runs)

- **breakdown · deepseek-flash**: fits every check ×16, cka: months in 2027-01..2027-03 ×1
- **breakdown · qwen3.8-flash**: json is {goals, milestones, pursuits} ×14, fits every check ×7, line “vocab” mapped ×1
- **intake · deepseek-flash**: read: deadline 2026-12-25 ×3, sql: kind skill ×3, watch: deadline 2026-12-25 ×3, asyncio: kind skill ×1, makemore: deadline none ×1
- **intake · qwen3.8-flash**: read: deadline 2026-12-25 ×3, sql: kind skill ×3, watch: deadline 2026-12-25 ×3, makemore: deadline none ×1, speak: kind skill ×1
- **schedule · deepseek-flash**: none
- **schedule · qwen3.8-flash**: none

## Judge (the other model; secondary to the graders)

**schedule**

| Model | Judge | n | spacing | urgency | fit |
| --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 24 | 4.7 | 4.7 | 5.0 |
| qwen3.8-flash | deepseek-flash | 24 | 4.7 | 4.8 | 4.9 |

**breakdown**

| Model | Judge | n | ordering | milestones | coverage |
| --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 8 | 5.0 | 4.9 | 5.0 |
| qwen3.8-flash | deepseek-flash | 5 | 4.8 | 4.6 | 5.0 |

## Judge vs Snow (calibration)

6 cases in `evals/calibration/`, none labelled yet. Fill `human.scores` (1-5 per criterion) in each file, then `npm run eval -- --report-only <results dir>`.

## Notes

- Cost = provider-reported usage × `config/prices.json`, frozen into each trace. qwen cached input is priced at the full input rate (an upper bound).
- Every eval call is in the trace store under `job: eval.*`; each run's traceId is in `results.json`.
