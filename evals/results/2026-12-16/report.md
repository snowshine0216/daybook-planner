# Eval report 2026-12-16

Commit `af467ea` · gold lock: ok · models: qwen3.8-flash, deepseek-flash · repeats: 3
Runs: 288 of 288 · spent ¥2.04 (from traces, incl. judge; a lower bound: 16 runs had a call that never answered) · wall time 4037.8 s
Rendered by `be76c1f` from that run's results (later report code, same rows).

## Results per suite × model

Tokens and ¥/answered run count only runs where every call answered; cost unknown = runs with a timed-out or unpriced call (no usage, possibly billed). Raw = the first answer passes the grader; final = after the app's repair round (a fallback counts as a fail). JSON valid counts answers that came back; call errors are timeouts and HTTP errors (each retried once). Stable = cases with the same final verdict in every repeat.

| Suite | Model | Runs | Raw pass | Final pass | Fallback | Infeasible honest | JSON valid | Call errors | p50 s | p95 s | Tokens/run | ¥/answered run | ¥ suite | Stable | Cost unknown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| breakdown | deepseek-flash | 36 | 50% | 53% | 0% | 100% | 100% | 0% | 7.0 | 44.4 | 4890 | ¥0.0156 | ¥0.560 | 58% | 0 |
| breakdown | qwen3.8-flash | 36 | 39% | 42% | 0% | 100% | 100% | 54% | 71.0 | 240.0 | 4697 | ¥0.0112 | ¥0.256 | 58% | 16 |
| intake | deepseek-flash | 36 | 78% | 78% | 0% | – | 100% | 0% | 1.3 | 4.5 | 790 | ¥0.0020 | ¥0.073 | 92% | 0 |
| intake | qwen3.8-flash | 36 | 78% | 78% | 0% | – | 100% | 0% | 5.5 | 39.9 | 1195 | ¥0.0026 | ¥0.092 | 83% | 0 |
| schedule | deepseek-flash | 72 | 99% | 100% | 0% | 100% | 100% | 0% | 3.5 | 7.5 | 1751 | ¥0.0047 | ¥0.340 | 100% | 0 |
| schedule | qwen3.8-flash | 72 | 90% | 100% | 0% | 100% | 100% | 0% | 21.4 | 63.5 | 3198 | ¥0.0072 | ¥0.521 | 100% | 0 |

## Most common problems (failed runs)

- **breakdown · deepseek-flash**: fits every check ×16, cka: months in 2027-01..2027-03 ×1
- **breakdown · qwen3.8-flash**: json is {goals, milestones, pursuits} ×14, fits every check ×7, line “vocab” mapped ×1
- **intake · deepseek-flash**: read: deadline 2026-12-25 ×3, sql: kind skill ×3, watch: deadline 2026-12-25 ×3, asyncio: kind skill ×1, makemore: deadline none ×1
- **intake · qwen3.8-flash**: read: deadline 2026-12-25 ×3, sql: kind skill ×3, watch: deadline 2026-12-25 ×3, makemore: deadline none ×1, speak: kind skill ×1
- **schedule · deepseek-flash**: none
- **schedule · qwen3.8-flash**: none

## Judge (the other model; secondary to the graders)

Only first-repeat runs that passed the graders are judged, so high means are partly selection.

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

- deepseek-flash: 144 runs at offpeak; its peak rates are 2× offpeak, so compare costs at the band you will use.
- Cost = provider-reported usage × `config/prices.json`, frozen into each trace. qwen cached input is priced at the full input rate (an upper bound).
- Every eval call is in the trace store under `job: eval.*`; each run's traceId is in `results.json`.
