# Eval report 2026-12-16

Commit `406e7ef` · gold lock: ok · grader code: locked · models: qwen3.8-flash, deepseek-flash · repeats: 3
Runs: 120 of 120 · spent ¥0.56 (from traces, incl. judge; a lower bound: 1 runs had a call that never answered) · wall time 431.9 s

## Results per suite × model

Tokens and ¥/answered run count only runs where every call answered; cost unknown = runs with a timed-out or unpriced call (no usage, possibly billed). Raw = the first answer passes the grader; final = after the app's repair round (a fallback counts as a fail). JSON valid counts answers that came back; call errors are timeouts and HTTP errors (each retried once). Stable = cases with the same final verdict in every repeat.

| Suite | Model | Runs | Raw pass | Final pass | Fallback | Infeasible honest | JSON valid | Call errors | p50 s | p95 s | Tokens/run | ¥/answered run | ¥ suite | Stable | Cost unknown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| coach | deepseek-flash | 30 | 93% | 93% | 0% | – | 100% | 0% | 1.3 | 2.8 | 1301 | ¥0.0021 | ¥0.063 | 80% | 0 |
| coach | qwen3.8-flash | 30 | 100% | 100% | 0% | – | 100% | 0% | 4.4 | 12.6 | 1576 | ¥0.0021 | ¥0.062 | 100% | 0 |
| summary | deepseek-flash | 30 | 100% | 100% | 0% | – | 100% | 0% | 3.3 | 8.7 | 942 | ¥0.0052 | ¥0.157 | 100% | 0 |
| summary | qwen3.8-flash | 30 | 100% | 100% | 0% | – | 100% | 0% | 16.8 | 55.4 | 2134 | ¥0.0051 | ¥0.148 | 100% | 1 |

## Most common problems (failed runs)

- **coach · deepseek-flash**: hour amounts are in the data ×1, quoted titles exist ×1
- **coach · qwen3.8-flash**: none
- **summary · deepseek-flash**: none
- **summary · qwen3.8-flash**: none

## Judge (the other model; secondary to the graders)

Only first-repeat runs that passed the graders are judged, so high yes-rates are partly selection. Questions: `evals/judge.mjs` RUBRIC.

**summary** (share of yes per question)

| Model | Judge | n | grounded | next | tone | accept |
| --- | --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 10 | 80% | 100% | 100% | 80% |
| qwen3.8-flash | deepseek-flash | 10 | 100% | 100% | 100% | 100% |

**coach** (share of yes per question)

| Model | Judge | n | answers | grounded | fits | accept |
| --- | --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 8 | 100% | 100% | 88% | 88% |
| qwen3.8-flash | deepseek-flash | 10 | 100% | 100% | 100% | 100% |

## Judge vs Snow (calibration)

6 cases in `evals/calibration/`, none labelled yet. Fill `human.answers` (true = yes, false = no) in each file, then `npm run eval -- --report-only <results dir>`.

## Notes

- deepseek-flash: 60 runs at peak; its peak rates are 2× offpeak, so compare costs at the band you will use.
- Cost = provider-reported usage × `config/prices.json`, frozen into each trace. qwen cached input is priced at the full input rate (an upper bound).
- Every eval call is in the trace store under `job: eval.*`; each run's traceId is in `results.json`.
