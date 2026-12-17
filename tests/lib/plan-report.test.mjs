// Progress report .md (T8, SPEC §116): per goal status, burn-up numbers, milestones ✓/✗, this week, deferred reasons.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planReport } from '../../js/lib/plan-report.js';
import { STATE, EMPTY } from './plan-io.fixtures.mjs';

const NOW = '2026-12-16T02:00:00.000Z';

test('the report has a title with the date, a section per goal with its pace, done / expected / planned hours', () => {
  const md = planReport(STATE, NOW);
  assert.match(md, /^# Plan progress — 2026-12-16\n/);
  assert.match(md, /^## Ship a RAG demo — (on track|behind \d+h|at risk.*)$/m);
  assert.match(md, /Done 2h · expected \S+h by today · planned 24h · target 2027-02-28 · 5h\/week/);
});

test('burn-up numbers by month, milestones ✓/✗, this week targets vs done, and deferral reasons', () => {
  const md = planReport(STATE, NOW);
  assert.match(md, /\| Month \| Planned \(cumulative\) \| Done \(cumulative\) \|\n\|---\|---\|---\|\n\| 2026-12 \| 8 \| 2 \|/);
  assert.match(md, /- ✗ 2026-12 Read DDIA 1-3 \(2 \/ 8h\)/);
  assert.match(md, /- ✗ 2027-01 Retrieval pipeline \(0 \/ 16h\)/);
  assert.match(md, /### This week \(2026-W51\)\n- DDIA ch\.1-3: 3h target, 2h done/);
  assert.match(md, /### Deferred\n- DDIA ch\.1-3 \(2026-12-14\): tired/);
});

test('pursuits without a goal are listed; an empty planner says so', () => {
  assert.match(planReport(STATE, NOW), /## Pursuits without a goal\n- Watch makemore: 0 \/ 4h, due 2026-12-21/);
  assert.match(planReport(EMPTY, NOW), /No goals or pursuits yet/);
});
