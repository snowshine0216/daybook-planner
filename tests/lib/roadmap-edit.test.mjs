// Editing the breakdown tree (T7, D10): every edited row is pinned; removes cascade; week targets re-plan around pins;
// regenerate keeps pinned rows; accept maps the tree to stored documents with consistent ids.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editRow, addMilestone, removeRow, setWeekTarget, recompute, mergePins } from '../../js/lib/roadmap-edit.js';
import { treeToDocs } from '../../js/lib/roadmap-accept.js';
import { validateRoadmap } from '../../js/lib/roadmap.js';
import { GOOD, CTX, OVER_BUDGET_JAN_MS } from './roadmap.fixtures.mjs';

const T = recompute(GOOD, CTX);

test('editing a row coerces numbers, pins it, and does not touch the input', () => {
  const t = editRow(T, 'milestones', 'g1m3', { effortHours: '40', title: 'Error analysis' });
  const m = t.milestones.find((x) => x.key === 'g1m3');
  assert.deepEqual([m.effortHours, m.title, m.pinned], [40, 'Error analysis', true]);
  assert.equal(T.milestones.find((x) => x.key === 'g1m3').effortHours, 36);
});

test('an over-budget month turns green when the user moves effort out of it (J12 path)', () => {
  const bad = recompute(OVER_BUDGET_JAN_MS, CTX);
  assert.ok(validateRoadmap(bad, CTX).some((v) => v.code === 'month_over_budget'));
  const fixed = recompute(editRow(bad, 'pursuits', 'p4', { effortHours: 36 }), CTX);
  assert.deepEqual(validateRoadmap(fixed, CTX), []);
});

test('add / remove: a removed milestone takes its pursuits and their targets; dangling "after" links are cleared', () => {
  const added = addMilestone(T, 'g2', '2027-03');
  assert.equal(added.milestones.filter((m) => m.goalKey === 'g2' && m.month === '2027-03').length, 2);
  assert.ok(added.milestones.at(-1).pinned);
  const cut = recompute(removeRow(T, 'milestones', 'g1m1'), CTX);
  assert.ok(!cut.pursuits.some((p) => ['p1', 'p2', 'p3'].includes(p.key)));
  assert.ok(!cut.weekTargets.some((w) => w.pursuitKey === 'p1'));
  assert.equal(cut.pursuits.find((p) => p.key === 'p4').after, undefined);
});

test('a typed week target is pinned and the rest of the effort re-spreads', () => {
  const t = recompute(setWeekTarget(T, 'p1', '2026-W51', 2), CTX);
  assert.deepEqual(t.weekTargets.filter((w) => w.pursuitKey === 'p1').map((w) => [w.weekKey, w.hours, Boolean(w.pinned)]), [['2026-W51', 2, true], ['2026-W52', 6, false]]);
});

test('regenerate keeps pinned rows from the old tree over the new answer', () => {
  const old = editRow(T, 'milestones', 'g1m3', { title: 'Mine' });
  const merged = mergePins({ ...GOOD, milestones: GOOD.milestones.filter((m) => m.key !== 'g1m3') }, old);
  assert.equal(merged.milestones.find((m) => m.key === 'g1m3').title, 'Mine');
});

test('accept maps keys to ids: milestones → goals, pursuits → milestones and goals, prerequisites and targets by id', () => {
  const n = { v: 0 };
  const docs = treeToDocs(T, { now: '2026-12-16T02:00:00.000Z', makeId: (p) => `${p}-${(n.v += 1)}`, text: 'roadmap text', model: 'm', traceId: 'pl_r' });
  const goal = docs.goals.find((g) => g.title === 'LLM evaluation engineer');
  assert.deepEqual([goal.kind, goal.weeklyBudgetHours, goal.roadmapId], ['outcome', 10, docs.roadmap.id]);
  const ms = docs.milestones.find((m) => m.title.startsWith('Foundations'));
  assert.deepEqual([ms.goalId, ms.effortHours, ms.status], [goal.id, 16, 'open']);
  const ddia = docs.pursuits.find((p) => p.title === 'DDIA ch.1-3');
  const harness = docs.pursuits.find((p) => p.title === 'Eval harness');
  assert.deepEqual([ddia.goalId, ddia.milestoneId, harness.prerequisites], [goal.id, ms.id, [ddia.id]]);
  assert.ok(docs.weekTargets.every((w) => docs.pursuits.some((p) => p.id === w.pursuitId) && /^\d{4}-W\d\d$/.test(w.weekKey)));
  assert.equal(docs.weekTargets.reduce((a, w) => a + w.hours, 0), T.weekTargets.reduce((a, w) => a + w.hours, 0));
});
