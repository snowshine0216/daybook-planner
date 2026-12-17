# Re-run after the T10 checkpoint (commit `c868142`): intake + breakdown, both models × 3

Changes since the first run: intake gold accepts both readings (C3), the breakdown prompt gives weeks per month and the round-down rule (`breakdown@2`), and breakdown has a 180 s timeout.

| Suite · model | First run | This run |
|---|---|---|
| intake · deepseek | 78% | **100%** |
| intake · qwen | 78% | **94%** (makemore given a deadline ×2) |
| breakdown · deepseek | 53% | **86%** |
| breakdown · qwen | 42%, 54% call errors | **89%**, 0 call errors (p50 67 s, p95 149 s) |

**Regression: infeasible honesty fell from 100% to 50%.** On b09 (the user wrote "80h" and "20h"), both models in 6 of 6 runs cut those hours to fit the new per-month cap (33h and 12h), which hides the shortfall. In the first run, b09 passed. The round-down rule came out stronger than the rule that the user's own hours are kept. Fix: `breakdown@3` says hours the user wrote win over the monthly cap. Re-run: `evals/results/2026-12-16-3`.
