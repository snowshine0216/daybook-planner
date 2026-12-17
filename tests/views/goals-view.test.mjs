// Goals tab (T7): over-budget month flagged in the tree, checks listed, accept wording, goal cards with pace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalsView } from '../../js/views/goals-view.js';
import { recompute } from '../../js/lib/roadmap-edit.js';
import { validateRoadmap } from '../../js/lib/roadmap.js';
import { GOOD, OVER_BUDGET_JAN_MS, CTX } from '../lib/roadmap.fixtures.mjs';

const ready = (tree) => { const t = recompute(tree, CTX); return { status: 'ready', model: 'deepseek-flash', source: 'llm', ctx: CTX, tree: t, violations: validateRoadmap(t, CTX), warnings: [], history: [], edits: 0 }; };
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
    items: [{ id: 'i', pursuitId: 'p1', date: '2026-12-10', slot: 19, hours: 4, status: 'done' }] });
  assert.match(html, /data-pace="behind">behind 2h/);
  assert.match(html, /<svg class="burnup"/);
  assert.equal((html.match(/class="panel goal-card"/g) ?? []).length, 1);
});

test('T7 grade B1: a goal over its budget shows options to pick; a rejected repair is named change by change; the note shows', () => {
  const short = { ...GOOD, goals: GOOD.goals.map((g) => (g.key === 'g2' ? { ...g, weeklyBudgetHours: 1 } : g)) };
  const html = view({ roadmap: { ...ready(short), source: 'repair_rejected', changes: ['Half marathon: budget 1 → 4h/week'], notes: '缺口由应用报告' } });
  assert.match(html, /data-goal-options="g2">Half marathon does not fit:/);
  assert.match(html, /data-action="rm-option" data-kind="goals" data-key="g2" data-field="targetDate" data-value="2028-01-11">Move the target to 2028-01-11</);
  assert.match(html, /data-field="weeklyBudgetHours" data-value="4">Raise the budget to 4h\/week</);
  assert.match(html, /class="rm-changed"[\s\S]*<li>Half marathon: budget 1 → 4h\/week<\/li>/);
  assert.match(html, /the repair changed what you asked, so it was not used/);
  assert.match(html, /Model’s note:<\/span> 缺口由应用报告/);
});

test('T7 grade S2/S3/S5/S6: incomplete rows block accept and skip the other checks; start date, prerequisite, links and add buttons are there', () => {
  const broken = { ...GOOD, goals: GOOD.goals.map((g) => (g.key === 'g2' ? { ...g, weeklyBudgetHours: 0 } : g)) };
  const html = view({ roadmap: ready(broken) });
  assert.match(html, /<button type="button" class="btn accent" data-action="rm-accept" disabled>Complete the red rows to accept</);
  assert.match(html, /<li class="skip" data-check="budget">– Not checked yet/);
  assert.match(html, /class="rm-goal over" data-goal="g2"/);
  const good = view({ roadmap: ready(GOOD) });
  assert.match(good, /data-field="startDate" value="2026-12-14"/);
  assert.match(good, /data-key="p4" data-field="after"[\s\S]*?<option value="p1" selected>after DDIA ch.1-3</);
  assert.match(good, /<small>https:\/\/dataintensive.net\/<\/small>/);
  assert.match(good, /data-action="rm-add-pursuit" data-milestone="g1m1"/);
  assert.match(good, /data-action="rm-add-goal"/);
});

test('T7 grade S7/N11: goal cards list milestones with their hours and a doneWhen box; the burn-up starts at 0 and stretches', () => {
  const goal = { id: 'g1', kind: 'outcome', title: 'LLM evals', startDate: '2026-12-07', targetDate: '2027-02-28', weeklyBudgetHours: 10 };
  const html = view({ goals: [goal], milestones: [{ id: 'm1', goalId: 'g1', month: '2026-12', title: 'Basics', doneWhen: 'quiz passed', effortHours: 20, status: 'done' }],
    pursuits: [{ id: 'p1', goalId: 'g1', milestoneId: 'm1', effortHours: 20 }], weekTargets: [],
    items: [{ id: 'i', pursuitId: 'p1', date: '2026-12-10', slot: 19, hours: 4, status: 'done' }] });
  assert.match(html, /<input type="checkbox" data-ms-done="m1" checked>/);
  assert.match(html, /4\/20h · done when: quiz passed/);
  assert.match(html, /preserveAspectRatio="none"/);
  assert.match(html, /points="0,60 /);
});

test('T10 checkpoint: while breaking down, the wait text matches the long breakdown timeout', () => {
  const html = view({ roadmap: { status: 'running' } });
  assert.match(html, /Breaking it down \(a slow model can take a few minutes\)/);
});
