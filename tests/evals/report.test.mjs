// Eval report (T10): header with commit, gold, spend; one table row per suite × model; problems; judge; calibration.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportOf } from '../../evals/lib/report.mjs';

const META = { date: '2026-12-16', commit: 'abc1234', dirty: false, gold: 'ok', graders: 'locked', models: ['qwen3.8-flash'], repeats: 3, ran: 10, planned: 12, stopped: true, maxCny: 1, spentCny: 1.0123, wallMs: 65000 };
const M = { suite: 'schedule', model: 'qwen3.8-flash', runs: 10, rawPass: 0.6, finalPass: 0.9, fallbackRate: 0.1, infeasibleHonest: null, jsonValid: 1, p50Ms: 12300, p95Ms: 40000, tokensPerRun: 3200, costPerRun: 0.0123, costSuite: 0.123, stable: 0.75, callErrors: 0.25 };

test('report: header, results row, problems, judge means and an unlabelled calibration note', () => {
  const md = reportOf({ meta: META, metrics: [M], top: [{ suite: 'schedule', model: 'qwen3.8-flash', top: [['overlap', 2]] }],
    judged: [{ suite: 'schedule', model: 'qwen3.8-flash', judge: 'deepseek-flash', n: 4, yes: { spread: 0.75, urgent: 1, fit: null, accept: 0.5 } }],
    calib: { total: 6, labelled: 0, pairs: 0, agree: null, kappa: null } });
  assert.match(md, /^# Eval report 2026-12-16/);
  assert.match(md, /gold lock: ok · grader code: locked ·/);
  assert.match(md, /Runs: 10 of 12 \(stopped at the ¥1 spend cap\) · spent ¥1\.01/);
  assert.match(md, /\| schedule \| qwen3\.8-flash \| 10 \| 60% \| 90% \| 10% \| – \| 100% \| 25% \| 12\.3 \| 40\.0 \| 3200 \| ¥0\.0123 \| ¥0\.123 \| 75% \|/);
  assert.match(md, /schedule · qwen3\.8-flash\*\*: overlap ×2/);
  assert.match(md, /\| qwen3\.8-flash \| deepseek-flash \| 4 \| 75% \| 100% \| – \| 50% \|/);
  assert.match(md, /share of yes/);
  assert.match(md, /Fill `human\.answers` \(true = yes, false = no\)/);
  assert.match(md, /6 cases in `evals\/calibration\/`, none labelled yet/);
});

test('report: labelled calibration gives the agreement; no judge says not run', () => {
  const md = reportOf({ meta: { ...META, stopped: false }, metrics: [], top: [], judged: [], calib: { total: 6, labelled: 6, pairs: 24, agree: 0.83, kappa: 0.61, judgeYesHumanNo: 3, judgeNoHumanYes: 1 } });
  assert.match(md, /6 of 6 cases labelled: the judge agrees with you on 83% of 24 answers \(κ 0\.61\)\. It said yes where you said no 3 times, no where you said yes 1 time\./);
  assert.match(md, /## Judge\n\nNot run\./);
  const legacy = reportOf({ meta: { ...META, stopped: false }, metrics: [], top: [], judged: [], legacyJudged: 12, calib: { total: 6, labelled: 0 } });
  assert.match(legacy, /## Judge\n\nJudged with judge@1 on a 1-5 scale, retired on 2026-12-16/);
  assert.doesNotMatch(md, /spend cap/);
});

test('T10 grade S2/S3/N1/N5: unknown costs, the price band, what the judge saw, and who rendered the report are stated', () => {
  const md = reportOf({ meta: { ...META, stopped: false, renderedBy: 'def5678' }, metrics: [{ ...M, costUnknown: 2 }], top: [],
    judged: [{ suite: 'schedule', model: 'qwen3.8-flash', judge: 'deepseek-flash', n: 4, yes: { spread: 1, urgent: 1, fit: 1, accept: 1 } }],
    calib: { total: 6, labelled: 0 }, bands: [{ model: 'deepseek-flash', counts: { offpeak: 144 }, ratio: 2 }] });
  assert.match(md, /spent ¥1\.01 \(from traces, incl\. judge; a lower bound: 2 runs had a call that never answered\)/);
  assert.match(md, /\| ¥\/answered run \|/);
  assert.match(md, /\| 75% \| 2 \|$/m);
  assert.match(md, /Rendered by `def5678` from that run's results/);
  assert.match(md, /deepseek-flash: 144 runs at offpeak; its peak rates are 2× offpeak/);
  assert.match(md, /Only first-repeat runs that passed the graders are judged/);
  const noJudge = reportOf({ meta: { ...META, stopped: false }, metrics: [], top: [], judged: [], calib: { total: 0, labelled: 0 } });
  assert.match(noJudge, /spent ¥1\.01 \(from traces\)/);
});
