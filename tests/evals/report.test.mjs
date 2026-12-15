// Eval report (T10): header with commit, gold, spend; one table row per suite × model; problems; judge; calibration.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportOf } from '../../evals/lib/report.mjs';

const META = { date: '2026-12-16', commit: 'abc1234', dirty: false, gold: 'ok', models: ['qwen3.8-flash'], repeats: 3, ran: 10, planned: 12, stopped: true, maxCny: 1, spentCny: 1.0123, wallMs: 65000 };
const M = { suite: 'schedule', model: 'qwen3.8-flash', runs: 10, rawPass: 0.6, finalPass: 0.9, fallbackRate: 0.1, infeasibleHonest: null, jsonValid: 1, p50Ms: 12300, p95Ms: 40000, tokensPerRun: 3200, costPerRun: 0.0123, costSuite: 0.123, stable: 0.75, callErrors: 0.25 };

test('report: header, results row, problems, judge means and an unlabelled calibration note', () => {
  const md = reportOf({ meta: META, metrics: [M], top: [{ suite: 'schedule', model: 'qwen3.8-flash', top: [['overlap', 2]] }],
    judged: [{ suite: 'schedule', model: 'qwen3.8-flash', judge: 'deepseek-flash', n: 4, means: { spacing: 3.5, urgency: 4, fit: null } }],
    calib: { total: 6, labelled: 0, pairs: 0, within1: null, exact: null } });
  assert.match(md, /^# Eval report 2026-12-16/);
  assert.match(md, /Runs: 10 of 12 \(stopped at the ¥1 spend cap\) · spent ¥1\.01/);
  assert.match(md, /\| schedule \| qwen3\.8-flash \| 10 \| 60% \| 90% \| 10% \| – \| 100% \| 25% \| 12\.3 \| 40\.0 \| 3200 \| ¥0\.0123 \| ¥0\.123 \| 75% \|/);
  assert.match(md, /schedule · qwen3\.8-flash\*\*: overlap ×2/);
  assert.match(md, /\| qwen3\.8-flash \| deepseek-flash \| 4 \| 3\.5 \| 4\.0 \| – \|/);
  assert.match(md, /6 cases in `evals\/calibration\/`, none labelled yet/);
});

test('report: labelled calibration gives the agreement; no judge says not run', () => {
  const md = reportOf({ meta: { ...META, stopped: false }, metrics: [], top: [], judged: [], calib: { total: 6, labelled: 6, pairs: 18, within1: 0.83, exact: 0.5 } });
  assert.match(md, /6 of 6 cases labelled: 83% of 18 scores within 1 point, 50% exact/);
  assert.match(md, /## Judge\n\nNot run\./);
  assert.doesNotMatch(md, /spend cap/);
});
