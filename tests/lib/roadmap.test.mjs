// validateRoadmap (T7): known-good and known-bad fixtures before any LLM code (Rule: validators first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRoadmap, roadmapChecks, milestoneEffort } from '../../js/lib/roadmap.js';
import { planWeekTargets } from '../../js/lib/roadmap-weeks.js';
import * as F from './roadmap.fixtures.mjs';

const withTargets = (tree) => ({ ...tree, weekTargets: planWeekTargets(tree, F.CTX) });
const codes = (tree) => validateRoadmap(withTargets(tree), F.CTX).map((v) => v.code);

test('the good 2-goal roadmap passes every check', () => {
  assert.deepEqual(validateRoadmap(withTargets(F.GOOD), F.CTX), []);
  assert.ok(roadmapChecks(withTargets(F.GOOD), F.CTX, []).every((c) => c.ok));
});

test('a month over the goal budget is flagged with the numbers and the three fixes', () => {
  const v = validateRoadmap(withTargets(F.OVER_BUDGET_JAN_MS), F.CTX).filter((x) => x.code === 'month_over_budget');
  assert.equal(v.length, 1);
  assert.deepEqual(v[0].path, { goal: 'g1', milestone: 'g1m2' });
  assert.match(v[0].message, /2027-01: 52h needs 11\.7h\/week, budget is 10h\/week/);
  assert.match(v[0].message, /move work to another month, cut scope, or raise the budget/);
});

test('milestone effort is the sum of its pursuits when it has any; pursuits over the milestone are flagged', () => {
  assert.equal(milestoneEffort(F.GOOD, F.GOOD.milestones[0]), 16);
  assert.equal(milestoneEffort(F.GOOD, F.GOOD.milestones[2]), 36);
  assert.ok(codes(F.OVER_BUDGET_JAN).includes('month_over_budget'));
});

test('dates: target before start, a milestone month outside the goal, a pursuit due after its month', () => {
  assert.ok(codes(F.BAD_DATES).includes('goal_dates'));
  assert.ok(codes(F.OUTSIDE_RANGE).includes('month_outside'));
  assert.ok(codes(F.PURSUIT_LATE).includes('pursuit_late'));
});

test('prerequisites: unknown, looping, or due after the pursuit that needs them', () => {
  assert.ok(codes(F.AFTER_LOOP).includes('pursuit_after'));
  const unknown = { ...F.GOOD, pursuits: F.GOOD.pursuits.map((p) => (p.key === 'p4' ? { ...p, after: 'nope' } : p)) };
  assert.ok(codes(unknown).includes('pursuit_after'));
});

test('a week whose targets exceed its free capacity is flagged; so is a pursuit whose targets fall short before its deadline', () => {
  const v = validateRoadmap(withTargets(F.OVER_CAPACITY_WEEK), F.CTX).filter((x) => x.code === 'week_over_capacity');
  assert.deepEqual(v.map((x) => x.path.week), ['2026-W51']);
  assert.match(v[0].message, /2026-W51: \d+h of targets > 15h free/);
  const short = { ...withTargets(F.GOOD), weekTargets: withTargets(F.GOOD).weekTargets.filter((t) => !(t.pursuitKey === 'p2' && t.weekKey === '2026-W52')) };
  assert.ok(validateRoadmap(short, F.CTX).some((x) => x.code === 'target_short' && x.path.pursuit === 'p2'));
});

test('the goal total over budget × weeks is flagged; malformed trees are shape errors, never crashes', () => {
  const heavy = { ...F.GOOD, milestones: F.GOOD.milestones.map((m) => (m.key === 'g2m3' ? { ...m, effortHours: 90 } : m)) };
  assert.ok(codes(heavy).includes('goal_over_budget'));
  [null, {}, { goals: 'x' }, { goals: [], milestones: [{}], pursuits: [] }].forEach((t) => {
    const v = validateRoadmap(t, F.CTX);
    assert.ok(v.length && v.every((x) => x.code === 'shape'), JSON.stringify(t));
  });
});

test('roadmapChecks names the busiest month and week against free time', () => {
  const rows = roadmapChecks(withTargets(F.GOOD), F.CTX, []);
  assert.match(rows.find((r) => r.id === 'capacity').text, /busiest month: 2027-02, 52h of 84h free/);
});
