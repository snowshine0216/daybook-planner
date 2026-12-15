// Breakdown job (T7): prompt states the levels and the rolling horizon; the parser turns the model's JSON into a tree,
// keeps only links that are in the user's text, and drops what does not link up, with a warning per drop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBreakdownMessages, buildBreakdownRepair, parseBreakdown, BREAKDOWN_VERSION } from '../../js/lib/roadmap-prompt.js';
import { validateRoadmap } from '../../js/lib/roadmap.js';
import { planWeekTargets } from '../../js/lib/roadmap-weeks.js';
import { GOOD, CTX, TODAY } from './roadmap.fixtures.mjs';

const TEXT = '## LLM evals by June (~10h/week)\n- Dec: DDIA ch.1-3 https://dataintensive.net/ and makemore\n## Half marathon 12 Apr 2027';

test('the prompt fixes today, the weekly free hours and the rolling horizon, and carries the text verbatim', () => {
  const [system, user] = buildBreakdownMessages(TEXT, CTX);
  assert.match(system.content, /pursuits only for milestones in .*current and next month/i);
  assert.match(system.content, /copy links exactly/i);
  const body = JSON.parse(user.content);
  assert.deepEqual([body.today, body.weeklyFreeHours, body.horizonEnd, body.roadmap], [TODAY, 21, '2027-01-31', TEXT]);
  assert.equal(BREAKDOWN_VERSION, 'breakdown@1');
});

test('a good answer becomes a tree that passes validateRoadmap once week targets are planned', () => {
  const json = { goals: GOOD.goals, milestones: GOOD.milestones, pursuits: GOOD.pursuits.map((p) => ({ ...p, resources: p.key === 'p1' ? ['https://dataintensive.net/'] : [] })) };
  const { tree, warnings } = parseBreakdown(json, { text: TEXT, today: TODAY });
  assert.deepEqual(warnings, []);
  const withTargets = { ...tree, weekTargets: planWeekTargets(tree, CTX) };
  assert.deepEqual(validateRoadmap(withTargets, CTX), []);
});

test('unlinked milestones and pursuits are dropped with warnings; invented links are dropped; numbers are clamped', () => {
  const json = {
    goals: [{ key: 'g', title: 'G', startDate: TODAY, targetDate: '2027-03-31', weeklyBudgetHours: 500 }],
    milestones: [{ key: 'm', goalKey: 'g', month: '2026-12', title: 'M', effortHours: 10 }, { key: 'x', goalKey: 'nope', month: '2027-01', title: 'X', effortHours: 5 }],
    pursuits: [{ key: 'p', milestoneKey: 'm', title: 'P', effortHours: 10, deadline: '2026-12-30', resources: ['https://made.up/x', 'https://dataintensive.net/'] },
      { key: 'q', milestoneKey: 'x', title: 'Q', effortHours: 3, deadline: '2027-01-10' }],
  };
  const { tree, warnings } = parseBreakdown(json, { text: TEXT, today: TODAY });
  assert.equal(tree.goals[0].weeklyBudgetHours, 84);
  assert.deepEqual([tree.milestones.map((m) => m.key), tree.pursuits.map((p) => p.key)], [['m'], ['p']]);
  assert.deepEqual(tree.pursuits[0].resources, ['https://dataintensive.net/']);
  assert.ok(warnings.some((w) => /X.*no goal/.test(w)) && warnings.some((w) => /Q.*no milestone/.test(w)) && warnings.some((w) => /made\.up/.test(w)));
});

test('not a breakdown → an empty tree and one warning; the repair prompt lists every violation', () => {
  assert.deepEqual(parseBreakdown({ nope: 1 }, { text: TEXT, today: TODAY }).tree, { goals: [], milestones: [], pursuits: [], weekTargets: [] });
  const msgs = buildBreakdownRepair(TEXT, CTX, { goals: [] }, [{ code: 'month_over_budget', message: 'Jan over by 8h' }]);
  assert.match(msgs.at(-1).content, /Jan over by 8h/);
});
