# Eval report 2026-12-16

Commit `11da06f` · gold lock: ok · grader code: locked · models: qwen3.8-flash, deepseek-flash · repeats: 3
Runs: 72 of 72 · spent ¥1.06 (from traces, incl. judge; a lower bound: 2 runs had a call that never answered) · wall time 805.9 s

## Results per suite × model

Tokens and ¥/answered run count only runs where every call answered; cost unknown = runs with a timed-out or unpriced call (no usage, possibly billed). Raw = the first answer passes the grader; final = after the app's repair round (a fallback counts as a fail). JSON valid counts answers that came back; call errors are timeouts and HTTP errors (each retried once). Stable = cases with the same final verdict in every repeat.

| Suite | Model | Runs | Raw pass | Final pass | Fallback | Infeasible honest | JSON valid | Call errors | p50 s | p95 s | Tokens/run | ¥/answered run | ¥ suite | Stable | Cost unknown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| breakdown | deepseek-flash | 36 | 100% | 100% | 0% | 100% | 100% | 0% | 4.6 | 16.1 | 2759 | ¥0.0083 | ¥0.298 | 100% | 0 |
| breakdown | qwen3.8-flash | 36 | 97% | 97% | 0% | 100% | 100% | 0% | 53.1 | 324.1 | 7208 | ¥0.0179 | ¥0.609 | 92% | 2 |

## Most common problems (failed runs)

- **breakdown · deepseek-flash**: none
- **breakdown · qwen3.8-flash**: fits every check ×1

## Judge (the other model; secondary to the graders)

Only first-repeat runs that passed the graders are judged, so high means are partly selection.

**breakdown**

| Model | Judge | n | ordering | milestones | coverage |
| --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 12 | 5.0 | 4.8 | 5.0 |
| qwen3.8-flash | deepseek-flash | 12 | 4.8 | 4.4 | 5.0 |

## Judge vs Snow (calibration)

6 cases in `evals/calibration/`, none labelled yet. Fill `human.scores` (1-5 per criterion) in each file, then `npm run eval -- --report-only <results dir>`.

## Notes

- deepseek-flash: 36 runs at offpeak; its peak rates are 2× offpeak, so compare costs at the band you will use.
- Cost = provider-reported usage × `config/prices.json`, frozen into each trace. qwen cached input is priced at the full input rate (an upper bound).
- Every eval call is in the trace store under `job: eval.*`; each run's traceId is in `results.json`.
