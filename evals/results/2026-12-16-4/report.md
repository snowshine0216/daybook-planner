# Eval report 2026-12-16

Commit `3e60a0c` · gold lock: ok · grader code: locked · models: qwen3.8-flash, deepseek-flash · repeats: 3
Runs: 120 of 120 · spent ¥0.58 (from traces, incl. judge) · wall time 415.6 s

## Results per suite × model

Tokens and ¥/answered run count only runs where every call answered; cost unknown = runs with a timed-out or unpriced call (no usage, possibly billed). Raw = the first answer passes the grader; final = after the app's repair round (a fallback counts as a fail). JSON valid counts answers that came back; call errors are timeouts and HTTP errors (each retried once). Stable = cases with the same final verdict in every repeat.

| Suite | Model | Runs | Raw pass | Final pass | Fallback | Infeasible honest | JSON valid | Call errors | p50 s | p95 s | Tokens/run | ¥/answered run | ¥ suite | Stable | Cost unknown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| coach | deepseek-flash | 30 | 90% | 90% | 0% | – | 100% | 0% | 1.8 | 2.7 | 1296 | ¥0.0021 | ¥0.062 | 80% | 0 |
| coach | qwen3.8-flash | 30 | 97% | 97% | 0% | – | 100% | 0% | 4.6 | 14.1 | 1623 | ¥0.0022 | ¥0.066 | 90% | 0 |
| summary | deepseek-flash | 30 | 100% | 100% | 0% | – | 100% | 0% | 3.6 | 6.2 | 985 | ¥0.0057 | ¥0.170 | 100% | 0 |
| summary | qwen3.8-flash | 30 | 100% | 100% | 0% | – | 100% | 0% | 14.6 | 27.6 | 1688 | ¥0.0039 | ¥0.117 | 100% | 0 |

## Most common problems (failed runs)

- **coach · deepseek-flash**: hour amounts are in the data ×2, quoted titles exist ×1
- **coach · qwen3.8-flash**: quoted titles exist ×1
- **summary · deepseek-flash**: none
- **summary · qwen3.8-flash**: none

## Judge (the other model; secondary to the graders)

Only first-repeat runs that passed the graders are judged, so high yes-rates are partly selection. Questions: `evals/judge.mjs` RUBRIC.

**summary** (share of yes per question)

| Model | Judge | n | grounded | next | tone | accept |
| --- | --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 10 | 50% | 100% | 90% | 50% |
| qwen3.8-flash | deepseek-flash | 10 | 80% | 100% | 90% | 70% |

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
