# Eval report 2026-12-16

Commit `c868142` · gold lock: ok · grader code: locked · models: qwen3.8-flash, deepseek-flash · repeats: 3
Runs: 144 of 144 · spent ¥1.33 (from traces, incl. judge) · wall time 892.2 s

## Results per suite × model

Tokens and ¥/answered run count only runs where every call answered; cost unknown = runs with a timed-out or unpriced call (no usage, possibly billed). Raw = the first answer passes the grader; final = after the app's repair round (a fallback counts as a fail). JSON valid counts answers that came back; call errors are timeouts and HTTP errors (each retried once). Stable = cases with the same final verdict in every repeat.

| Suite | Model | Runs | Raw pass | Final pass | Fallback | Infeasible honest | JSON valid | Call errors | p50 s | p95 s | Tokens/run | ¥/answered run | ¥ suite | Stable | Cost unknown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| breakdown | deepseek-flash | 36 | 86% | 86% | 0% | 50% | 100% | 0% | 5.5 | 21.0 | 2836 | ¥0.0085 | ¥0.306 | 83% | 0 |
| breakdown | qwen3.8-flash | 36 | 89% | 89% | 0% | 50% | 100% | 0% | 67.2 | 149.1 | 8416 | ¥0.0212 | ¥0.765 | 92% | 0 |
| intake | deepseek-flash | 36 | 100% | 100% | 0% | – | 100% | 0% | 1.4 | 5.0 | 820 | ¥0.0022 | ¥0.077 | 100% | 0 |
| intake | qwen3.8-flash | 36 | 94% | 94% | 0% | – | 100% | 0% | 6.2 | 38.2 | 1392 | ¥0.0031 | ¥0.112 | 92% | 0 |

## Most common problems (failed runs)

- **breakdown · deepseek-flash**: shortfall reported, not hidden ×3, fits every check ×1, line “fit” mapped ×1
- **breakdown · qwen3.8-flash**: shortfall reported, not hidden ×3, line “n2 语法” mapped ×1, line “模拟” mapped ×1, line “阅读” mapped ×1
- **intake · deepseek-flash**: none
- **intake · qwen3.8-flash**: makemore: deadline none ×2

## Judge (the other model; secondary to the graders)

Only first-repeat runs that passed the graders are judged, so high means are partly selection.

**breakdown**

| Model | Judge | n | ordering | milestones | coverage |
| --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 11 | 4.8 | 5.0 | 5.0 |
| qwen3.8-flash | deepseek-flash | 11 | 4.9 | 4.2 | 5.0 |

## Judge vs Snow (calibration)

6 cases in `evals/calibration/`, none labelled yet. Fill `human.scores` (1-5 per criterion) in each file, then `npm run eval -- --report-only <results dir>`.

## Notes

- deepseek-flash: 72 runs at offpeak; its peak rates are 2× offpeak, so compare costs at the band you will use.
- Cost = provider-reported usage × `config/prices.json`, frozen into each trace. qwen cached input is priced at the full input rate (an upper bound).
- Every eval call is in the trace store under `job: eval.*`; each run's traceId is in `results.json`.
