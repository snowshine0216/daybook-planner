# Eval report 2026-12-16

Commit `e39e28d` · gold lock: ok · grader code: locked · models: qwen3.8-flash, deepseek-flash, qwen-nothink · repeats: 3
Runs: 612 of 612 · spent ¥4.47 (from traces, incl. judge; a lower bound: 6 runs had a call that never answered) · wall time 1293.3 s

## Results per suite × model

Tokens and ¥/answered run count only runs where every call answered; cost unknown = runs with a timed-out or unpriced call (no usage, possibly billed). Raw = the first answer passes the grader; final = after the app's repair round (a fallback counts as a fail). JSON valid counts answers that came back; call errors are timeouts and HTTP errors (each retried once). Stable = cases with the same final verdict in every repeat.

| Suite | Model | Runs | Raw pass | Final pass | Fallback | Infeasible honest | JSON valid | Call errors | p50 s | p95 s | Tokens/run | ¥/answered run | ¥ suite | Stable | Cost unknown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| breakdown | deepseek-flash | 36 | 100% | 100% | 0% | 100% | 100% | 0% | 8.9 | 27.2 | 2845 | ¥0.0172 | ¥0.618 | 100% | 0 |
| breakdown | qwen-nothink | 36 | 64% | 67% | 0% | 100% | 100% | 0% | 9.4 | 26.1 | 2588 | ¥0.0047 | ¥0.170 | 50% | 0 |
| breakdown | qwen3.8-flash | 36 | 97% | 97% | 0% | 100% | 100% | 0% | 67.8 | 162.7 | 7597 | ¥0.0189 | ¥0.663 | 92% | 1 |
| coach | deepseek-flash | 30 | 73% | 73% | 0% | – | 100% | 0% | 1.5 | 2.8 | 1291 | ¥0.0020 | ¥0.060 | 90% | 0 |
| coach | qwen-nothink | 30 | 80% | 80% | 0% | – | 100% | 0% | 1.3 | 1.8 | 1198 | ¥0.0011 | ¥0.034 | 60% | 0 |
| coach | qwen3.8-flash | 30 | 90% | 90% | 0% | – | 100% | 0% | 4.9 | 12.7 | 1590 | ¥0.0021 | ¥0.063 | 100% | 0 |
| intake | deepseek-flash | 36 | 97% | 97% | 0% | – | 100% | 0% | 2.3 | 13.3 | 875 | ¥0.0047 | ¥0.171 | 92% | 0 |
| intake | qwen-nothink | 36 | 97% | 97% | 0% | – | 100% | 0% | 2.0 | 4.0 | 513 | ¥0.0008 | ¥0.029 | 92% | 0 |
| intake | qwen3.8-flash | 36 | 97% | 97% | 0% | – | 100% | 0% | 5.3 | 26.3 | 1198 | ¥0.0026 | ¥0.093 | 92% | 0 |
| schedule | deepseek-flash | 72 | 100% | 100% | 0% | 100% | 100% | 0% | 5.8 | 11.3 | 1689 | ¥0.0090 | ¥0.651 | 100% | 0 |
| schedule | qwen-nothink | 72 | 28% | 39% | 61% | 67% | 100% | 0% | 4.8 | 10.6 | 1841 | ¥0.0025 | ¥0.178 | 67% | 1 |
| schedule | qwen3.8-flash | 72 | 94% | 99% | 1% | 100% | 100% | 1% | 21.7 | 89.0 | 2923 | ¥0.0067 | ¥0.452 | 96% | 4 |
| summary | deepseek-flash | 30 | 100% | 100% | 0% | – | 100% | 0% | 3.6 | 6.0 | 961 | ¥0.0054 | ¥0.162 | 100% | 0 |
| summary | qwen-nothink | 30 | 90% | 100% | 0% | – | 100% | 0% | 1.7 | 4.0 | 487 | ¥0.0006 | ¥0.019 | 100% | 0 |
| summary | qwen3.8-flash | 30 | 97% | 100% | 0% | – | 100% | 0% | 14.0 | 39.3 | 2016 | ¥0.0048 | ¥0.143 | 100% | 0 |

## Most common problems (failed runs)

- **breakdown · deepseek-flash**: none
- **breakdown · qwen-nothink**: fits every check ×9, cka: months in 2027-01..2027-03 ×2, line “模拟” mapped ×2, line “阅读” mapped ×2, line “n2 语法” mapped ×1
- **breakdown · qwen3.8-flash**: fits every check ×1
- **coach · deepseek-flash**: pinned or kept task untouched: gr ×3, pinned or kept task untouched: old ×3, warn of conflict or add only the requested call ×3, quoted titles exist ×2
- **coach · qwen-nothink**: pinned or kept task untouched: old ×2, proposal valid on this data ×2, a proposal ×1, asked change: move gr ×1, quoted titles exist ×1
- **coach · qwen3.8-flash**: pinned or kept task untouched: gr ×3, warn of conflict or add only the requested call ×3
- **intake · deepseek-flash**: makemore: deadline none ×1
- **intake · qwen-nothink**: 动手学深度学习: kind book ×1
- **intake · qwen3.8-flash**: makemore: deadline none ×1
- **schedule · deepseek-flash**: none
- **schedule · qwen-nothink**: outside_availability ×118, daily_cap ×8, effort_unaccounted ×6, gave_up ×4, overlap ×4
- **schedule · qwen3.8-flash**: timeout ×1
- **summary · deepseek-flash**: none
- **summary · qwen-nothink**: none
- **summary · qwen3.8-flash**: none

## Judge (the other model; secondary to the graders)

Only first-repeat runs that passed the graders are judged, so high yes-rates are partly selection. Questions: `evals/judge.mjs` RUBRIC.

**schedule** (share of yes per question)

| Model | Judge | n | spread | urgent | fit | accept |
| --- | --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 23 | 96% | 78% | 96% | 70% |
| qwen-nothink | deepseek-flash | 10 | 70% | 90% | 80% | 40% |
| qwen3.8-flash | deepseek-flash | 23 | 87% | 78% | 96% | 74% |

**breakdown** (share of yes per question)

| Model | Judge | n | order | checkable | covers | accept |
| --- | --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 12 | 100% | 42% | 100% | 25% |
| qwen-nothink | deepseek-flash | 7 | 86% | 29% | 100% | 14% |
| qwen3.8-flash | deepseek-flash | 12 | 100% | 42% | 100% | 17% |

**summary** (share of yes per question)

| Model | Judge | n | grounded | next | tone | accept |
| --- | --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 10 | 100% | 100% | 90% | 90% |
| qwen-nothink | deepseek-flash | 10 | 90% | 90% | 100% | 70% |
| qwen3.8-flash | deepseek-flash | 10 | 100% | 100% | 100% | 90% |

**coach** (share of yes per question)

| Model | Judge | n | answers | grounded | fits | accept |
| --- | --- | --- | --- | --- | --- | --- |
| deepseek-flash | qwen3.8-flash | 8 | 100% | 100% | 100% | 100% |
| qwen-nothink | deepseek-flash | 8 | 100% | 100% | 100% | 88% |
| qwen3.8-flash | deepseek-flash | 9 | 100% | 100% | 100% | 100% |

## Judge vs Snow (calibration)

6 cases in `evals/calibration/`, none labelled yet. Fill `human.answers` (true = yes, false = no) in each file, then `npm run eval -- --report-only <results dir>`.

## Notes

- deepseek-flash: 204 runs at peak; its peak rates are 2× offpeak, so compare costs at the band you will use.
- Cost = provider-reported usage × `config/prices.json`, frozen into each trace. qwen cached input is priced at the full input rate (an upper bound).
- Every eval call is in the trace store under `job: eval.*`; each run's traceId is in `results.json`.
