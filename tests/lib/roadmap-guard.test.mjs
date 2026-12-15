// Roadmap guard (T7 grade B1): the repair round may move work, never the user's own asks. A shortfall is shown
// with options for the user to pick; a repair that changed a date, a budget or cut effort is not used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repairList, changedAsks, shortfallOptions } from '../../js/lib/roadmap-guard.js';
import { validateRoadmap } from '../../js/lib/roadmap.js';
import { planWeekTargets } from '../../js/lib/roadmap-weeks.js';
import * as F from './roadmap.fixtures.mjs';

const full = (tree) => ({ ...tree, weekTargets: planWeekTargets(tree, F.CTX) });
const setGoal = (tree, key, patch) => ({ ...tree, goals: tree.goals.map((g) => (g.key === key ? { ...g, ...patch } : g)) });
// Half marathon at 1h/week: 56h cannot fit before 2027-04-12 (about 16.9 weeks).
const SHORT = setGoal(F.GOOD, 'g2', { weeklyBudgetHours: 1 });

test('only problems the model can fix without touching your asks go to repair', () => {
  const v = validateRoadmap(full(F.OVER_BUDGET_JAN_MS), F.CTX);
  assert.deepEqual(repairList(v).map((x) => x.code), ['month_over_budget']);
  const short = validateRoadmap(full(SHORT), F.CTX);
  assert.ok(short.some((x) => x.code === 'goal_over_budget'));
  assert.deepEqual(repairList(short), [], 'a goal over its own budget is a shortfall for the user, and its months go with it');
  assert.deepEqual(repairList([{ code: 'week_over_capacity', path: { week: 'x' } }, { code: 'target_short', path: { pursuit: 'p1' } }]), [],
    'week targets are planned by code, not by the model');
});

test('a repair that moved a target date, cut a budget or cut effort is named change by change', () => {
  const moved = setGoal(setGoal(F.GOOD, 'g1', { targetDate: '2027-07-31' }), 'g2', { weeklyBudgetHours: 3 });
  const cut = { ...moved, pursuits: moved.pursuits.map((p) => (p.key === 'p4' ? { ...p, effortHours: 20 } : p)) };
  assert.deepEqual(changedAsks(F.GOOD, cut), [
    'LLM evaluation engineer: target 2027-06-30 → 2027-07-31',
    'LLM evaluation engineer: effort 172h → 156h',
    'Half marathon: budget 4 → 3h/week',
  ]);
});

test('moving work between months, renaming, or a goal matched by title under a new key is not a change of asks', () => {
  const moved = { ...F.GOOD, milestones: F.GOOD.milestones.map((m) => (m.key === 'g1m4' ? { ...m, effortHours: 22 } : m.key === 'g1m5' ? { ...m, effortHours: 32 } : m)) };
  assert.deepEqual(changedAsks(F.GOOD, moved), []);
  const rekeyed = { ...F.GOOD, goals: F.GOOD.goals.map((g) => (g.key === 'g2' ? { ...g, key: 'gX' } : g)), milestones: F.GOOD.milestones.map((m) => (m.goalKey === 'g2' ? { ...m, goalKey: 'gX' } : m)) };
  assert.deepEqual(changedAsks(F.GOOD, rekeyed), []);
  assert.deepEqual(changedAsks(F.GOOD, { ...F.GOOD, goals: [F.GOOD.goals[0]], milestones: F.GOOD.milestones.filter((m) => m.goalKey === 'g1') }), ['Half marathon: dropped']);
});

test('a goal over its budget gets two concrete options: a later target, or a higher budget', () => {
  const opts = shortfallOptions(full(SHORT), F.CTX, 'g2');
  assert.deepEqual(opts, [
    { label: 'Move the target to 2028-01-11', kind: 'goals', key: 'g2', field: 'targetDate', value: '2028-01-11' },
    { label: 'Raise the budget to 4h/week', kind: 'goals', key: 'g2', field: 'weeklyBudgetHours', value: 4 },
  ]);
  const fixed = setGoal(SHORT, 'g2', { targetDate: '2028-01-11' });
  assert.ok(!validateRoadmap(full(fixed), F.CTX).some((x) => x.code === 'goal_over_budget' && x.path.goal === 'g2'));
  assert.deepEqual(shortfallOptions(full(F.GOOD), F.CTX, 'g1'), []);
});
