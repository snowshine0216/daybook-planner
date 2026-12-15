// Goals tab (T7): over-budget month flagged in the tree, checks listed, accept wording, goal cards with pace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalsView } from '../../js/views/goals-view.js';
import { recompute } from '../../js/lib/roadmap-edit.js';
import { validateRoadmap } from '../../js/lib/roadmap.js';
import { GOOD, OVER_BUDGET_JAN_MS, CTX } from '../lib/roadmap.fixtures.mjs';

const ready = (tree) => { const t = recompute(tree, CTX); return { status: 'ready', model: 'deepseek-flash', source: 'llm', ctx: CTX, tree: t, violations: validateRoadmap(t, CTX), warnings: [], history: [], edited: false }; };
const view = (extra) => goalsView({ goals: [], milestones: [], pursuits: [], items: [], weekTargets: [], roadmap: null, roadmapModel: 'deepseek-flash', rmZoom: 'month', round: 0, ctx: CTX, ...extra });

test('an over-budget month is marked "over" on its row and in the checks; accept says "anyway"', () => {
  const html = view({ roadmap: ready(OVER_BUDGET_JAN_MS) });
  assert.match(html, /class="rm-ms over" data-milestone="g1m2"/);
  assert.match(html, /<li class="bad" data-check="budget">/);
  assert.match(html, /Accept anyway \(\d+ problems?\)/);
  assert.match(view({ roadmap: ready(GOOD) }), />Accept plan</);
});

test('week zoom shows a target input per pursuit per week and the total against free time', () => {
  const html = view({ roadmap: ready(GOOD), rmZoom: 'week' });
  assert.match(html, /data-rm="target" data-key="p1" data-week="2026-W51" value="4"/);
  assert.match(html, /data-week-total="2026-W51">\d+\/15h/);
});

test('a stored outcome goal gets a card with its pace label and a burn-up', () => {
  const goal = { id: 'g1', kind: 'outcome', title: 'LLM evals', startDate: '2026-12-07', targetDate: '2027-02-28', weeklyBudgetHours: 10 };
  const html = view({ goals: [goal, { id: 'w', period: 'week', key: '2026-W51', title: 'focus' }], milestones: [{ id: 'm1', goalId: 'g1', month: '2026-12', effortHours: 20 }],
    pursuits: [{ id: 'p1', goalId: 'g1', milestoneId: 'm1', effortHours: 20 }], weekTargets: [{ weekKey: '2026-W50', pursuitId: 'p1', hours: 4 }, { weekKey: '2026-W51', pursuitId: 'p1', hours: 7 }],
    items: [{ id: 'i', pursuitId: 'p1', date: '2026-12-10', slot: 19, hours: 5, status: 'done' }] });
  assert.match(html, /data-pace="behind">behind 2h/);
  assert.match(html, /<svg class="burnup"/);
  assert.equal((html.match(/class="panel goal-card"/g) ?? []).length, 1);
});
