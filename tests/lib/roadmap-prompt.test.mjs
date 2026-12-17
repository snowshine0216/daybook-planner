// Breakdown job (T7): prompt states the levels and the rolling horizon; the parser turns the model's JSON into a tree,
// keeps only links that are in the user's text, and drops what does not link up, with a warning per drop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBreakdownMessages, buildBreakdownRepair, parseBreakdown, BREAKDOWN_VERSION, REPAIR_VERSION } from '../../js/lib/roadmap-prompt.js';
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
  assert.ok(warnings.some((w) => /X.*its goal/.test(w)) && warnings.some((w) => /Q.*its month/.test(w)) && warnings.some((w) => /made\.up/.test(w)));
});

test('not a breakdown → an empty tree and one warning; the repair prompt lists every violation', () => {
  assert.deepEqual(parseBreakdown({ nope: 1 }, { text: TEXT, today: TODAY }).tree, { goals: [], milestones: [], pursuits: [], weekTargets: [] });
  const msgs = buildBreakdownRepair(TEXT, CTX, { goals: [] }, [{ code: 'month_over_budget', message: 'Jan over by 8h' }]);
  assert.match(msgs.at(-1).content, /Jan over by 8h/);
});

test('T7 grade S1: regenerate sends the kept rows with their keys and says to return them unchanged', () => {
  const keep = { goals: [GOOD.goals[1]], milestones: [], pursuits: [] };
  const [system, user] = buildBreakdownMessages(TEXT, CTX, keep);
  assert.match(system.content, /keep.*unchanged.*same keys/i);
  assert.deepEqual(JSON.parse(user.content).keep.goals.map((g) => g.key), ['g2']);
  assert.equal(JSON.parse(buildBreakdownMessages(TEXT, CTX)[1].content).keep, undefined);
});

test('T7 grade B1: the prompts forbid changing the user\'s dates, budgets and effort; repair has its own version', () => {
  const [system] = buildBreakdownMessages(TEXT, CTX);
  assert.match(system.content, /never change a date, a weekly budget or an effort the user wrote/i);
  const last = buildBreakdownRepair(TEXT, CTX, { goals: [] }, [{ code: 'month_over_budget', message: 'Jan over' }]).at(-1).content;
  assert.match(last, /keep every goal's startDate, targetDate and weeklyBudgetHours/i);
  assert.match(last, /do not cut total effort/i);
});

test('T7 grade N8/N13: the model note is kept; a month whose goal is unknown says so', () => {
  const json = { goals: [{ key: 'g', title: 'G', startDate: TODAY, targetDate: '2027-03-31', weeklyBudgetHours: 5 }],
    milestones: [{ key: 'x', goalKey: 'nope', month: '2027-01', title: 'X', effortHours: 5 }, { key: 'y', goalKey: 'g', month: 'Jan', title: 'Y', effortHours: 5 }], pursuits: [], notes: '缺口由应用报告' };
  const r = parseBreakdown(json, { text: TEXT, today: TODAY });
  assert.equal(r.notes, '缺口由应用报告');
  assert.deepEqual(r.warnings, ['X: its goal is not in the answer; dropped.', 'Y: no month; dropped.']);
});

test('T7 re-grade N-b: the repair prompt drops the user-facing "Fix: … cut scope" hints that contradict its rule', () => {
  const v = [{ code: 'month_over_budget', message: 'G · 2027-01: 20h needs 5h/week, budget is 4h/week (over by 4h). Fix: move work to another month, cut scope, or raise the budget.' }];
  const last = buildBreakdownRepair(TEXT, CTX, { goals: [] }, v).at(-1).content;
  assert.match(last, /- G · 2027-01: 20h needs 5h\/week, budget is 4h\/week \(over by 4h\)\.\n/);
  assert.doesNotMatch(last, /cut scope/);
  assert.equal(REPAIR_VERSION, 'breakdown-repair@2');
});

// T10 checkpoint (Snow, 2026-12-16): most breakdown fails were months a fraction of an hour over budget ("9h needs
// 2h/week, over by 0.2h"), so the model gets each month's weeks and the rule to round a month's effort down.
test('the breakdown prompt gives weeks per month (as the checks count them) and says to round a month down', () => {
  const [system, user] = buildBreakdownMessages(TEXT, CTX);
  assert.match(system.content, /at most weeklyBudgetHours × its weeks in that month, rounded down to a whole hour/);
  const { monthWeeks } = JSON.parse(user.content);
  assert.equal(monthWeeks['2027-01'], 4.43);
  assert.equal(monthWeeks['2026-12'], Math.round((16 / 7) * 100) / 100, 'December from today (16th) to the 31st');
  assert.equal(Object.keys(monthWeeks).length, 13);
});

// T10 re-run 2026-12-16-2: with the round-down rule, both models cut "80h" to 33h on b09 and hid the shortfall.
test('hours the user wrote win over the monthly cap: the prompt says so, after the cap rule', () => {
  const [system] = buildBreakdownMessages(TEXT, CTX);
  const cap = system.content.indexOf('rounded down to a whole hour');
  const wins = system.content.search(/Hours the user wrote win over that cap/);
  assert.ok(cap > 0 && wins > cap, system.content);
  assert.match(system.content, /never cut them to fit/);
  assert.equal(BREAKDOWN_VERSION, 'breakdown@3');
});
