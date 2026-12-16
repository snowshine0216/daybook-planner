# T17 model recommendation

Keep **DeepSeek Flash** as the single interactive default. It passed all 72 scheduling and 36 roadmap trials, with median times of 5.8 and 8.9 seconds. Qwen 3.8 Flash with thinking scored three more passes overall, all from a net advantage in Coach, but took 21.7 and 67.8 seconds respectively on scheduling and roadmaps.

## Recommended defaults by job

| Job | Model | Passed | Median | Recorded cost for these trials |
|---|---|---:|---:|---:|
| Intake | Qwen without thinking | 35/36 | 2.0 s | ¥0.029 |
| Schedule | DeepSeek Flash | 72/72 | 5.8 s | ¥0.651 |
| Roadmap | DeepSeek Flash | 36/36 | 8.9 s | ¥0.618 |
| Briefs | DeepSeek Flash | 30/30 | 3.6 s | ¥0.162 |
| Coach | Qwen 3.8 Flash with thinking | 27/30 | 4.9 s | ¥0.063 |

These choices would have passed **200/204** for **¥1.524** in recorded generation costs. This is a retrospective selection on the same cases. No saved settings were changed. All three models tied on intake. For briefs, Qwen without thinking was fastest and cheapest, but needed three repairs and received 7/10 secondary accept votes versus DeepSeek's 9/10. DeepSeek passed all briefs on the first attempt. Avoid Qwen without thinking for scheduling, where 44/72 trials fell back to the deterministic scheduler.

## Full comparison

| Model | First pass | Final pass | Median across jobs | Recorded generation cost |
|---|---:|---:|---:|---:|
| DeepSeek Flash | 195/204 | 195/204 | 4.44 s | ¥1.663 |
| Qwen 3.8 Flash | 194/204 | 198/204 | 17.49 s | ¥1.475 |
| Qwen without thinking | 129/204 | 141/204 | 2.86 s | ¥0.432 |

The [suite report](report.md) and [raw results](results.json) cover 68 synthetic cases, three repeats each, at locked revision `e39e28d`. Eight trials could run concurrently. Latencies sum each trial's provider attempts. DeepSeek ran at peak prices throughout. The later [review repairs](../../../docs/T17-review.md) affect persistence, imports and display. No model inputs, evaluation flows or grader dependencies changed.

### Where the models need supervision

- **c07**. Qwen with thinking left Old report alone in 3/3 trials. DeepSeek marked it done in 3/3. Qwen without thinking deferred it twice. A proposal still requires Apply.
- **c10**. Only 1/9 answers passed. Both thinking configurations moved Groceries in every repeat. Qwen without thinking proposed a conflicting call twice and warned about the conflict once. Review affected tasks before applying. The new gold detects these errors during evaluation. It does not enforce intent in the app.
- **e02**. All 9 answers passed with the overdue completion at noon UTC and the eval clock pinned to UTC.
- **Roadmap quality**. The automated checks measure feasibility and coverage. The secondary judge accepted only 3/12 DeepSeek roadmaps as written. For example, b01 lacked an objective test for a SQL skill. Require a concrete deliverable or test for each milestone.

### Cost and evidence

The trace audit matched all 612 trial ids and 143 eligible judge requests to 832 unique provider attempts. Recorded generation cost was ¥3.5702 and judging added ¥0.8980, totaling **¥4.4682** against the ¥15 stop threshold. Seven generation attempts across six trials and five judge attempts across four requests timed out. Their missing usage may be billed. Configured prices also estimate cache charges and exclude discounts. The amount is an estimate, not an invoice. The suite report excludes entire trials with unknown costs from its cost columns. The table above includes priced attempts from those trials, which explains the difference.

Only first-repeat passing answers in the four judged suites were eligible. Of 143 judge requests, 142 returned usable ratings. The six existing calibration cases have no human labels yet. Coach calibration remains deferred. Judge votes are secondary evidence. No private-note fixture text appeared in the recorded requests.
