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

test('T7 grade N5/N6: no budget maths on inverted dates; "over by" keeps one decimal; a pursuit due before its month starts is late', () => {
  const v = validateRoadmap(withTargets(F.BAD_DATES), F.CTX).filter((x) => x.path.goal === 'g2');
  assert.deepEqual([...new Set(v.map((x) => x.code))].filter((c) => /budget/.test(c)), []);
  const tight = { ...F.GOOD, milestones: F.GOOD.milestones.map((m) => (m.key === 'g1m2' ? { ...m, effortHours: 44.5 } : m)),
    pursuits: F.GOOD.pursuits.map((p) => (p.key === 'p4' ? { ...p, effortHours: 45 } : p)) };
  const over = validateRoadmap(withTargets(tight), F.CTX).find((x) => x.code === 'month_over_budget');
  assert.match(over.message, /over by 0\.8h/);
  const early = { ...F.GOOD, pursuits: F.GOOD.pursuits.map((p) => (p.key === 'p4' ? { ...p, deadline: '2026-12-30' } : p)) };
  const late = validateRoadmap(withTargets(early), F.CTX).find((x) => x.code === 'pursuit_late' && x.path.pursuit === 'p4');
  assert.match(late.message, /Eval harness: due 2026-12-30, before its month \(2027-01\) starts/);
});

test('T7 grade S2: an unknown prerequisite is named in words, not by key', () => {
  const unknown = { ...F.GOOD, pursuits: F.GOOD.pursuits.map((p) => (p.key === 'p4' ? { ...p, after: 'p-ghost' } : p)) };
  const v = validateRoadmap(withTargets(unknown), F.CTX).find((x) => x.code === 'pursuit_after');
  assert.equal(v.message, 'Eval harness: comes after a pursuit that is not in the plan');
});

test('T7 grade S4: hours other goals already hold in a week or month are not free for this roadmap', () => {
  const ctx = { ...F.CTX, committed: { weeks: { '2026-W52': 10 }, months: { '2027-02': 40 } } };
  const rows = roadmapChecks(withTargets(F.GOOD), ctx, validateRoadmap(withTargets(F.GOOD), ctx));
  assert.match(rows.find((r) => r.id === 'capacity').text, /2027-02: 52h planned across goals > 44h free/);
});

test('T7 grade S2: while any row is incomplete, the other checks say "not checked yet" instead of ✓', () => {
  const broken = { ...F.GOOD, goals: F.GOOD.goals.map((g) => (g.key === 'g2' ? { ...g, weeklyBudgetHours: 0 } : g)) };
  const rows = roadmapChecks(broken, F.CTX, validateRoadmap(broken, F.CTX));
  assert.equal(rows.find((r) => r.id === 'shape').ok, false);
  assert.ok(rows.filter((r) => r.id !== 'shape').every((r) => r.ok === null && /not checked yet/i.test(r.text)));
});
