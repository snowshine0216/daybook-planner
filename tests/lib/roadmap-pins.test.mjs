// Regenerate with pins (T7 grade S1): pinned rows and the rows they hang from are kept; the new answer's rows that are
// the same thing (same title, or same goal + month) are dropped, even under new keys; a new row that reuses a kept key
// under another meaning gets a fresh key. No duplicate goal, no orphan pursuit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergePins, keptRows } from '../../js/lib/roadmap-pins.js';
import { editRow, setWeekTarget } from '../../js/lib/roadmap-edit.js';
import { shapeErrors } from '../../js/lib/roadmap-shape.js';
import { GOOD } from './roadmap.fixtures.mjs';

const rekey = (tree, suffix) => ({
  goals: tree.goals.map((g) => ({ ...g, key: g.key + suffix })),
  milestones: tree.milestones.map((m) => ({ ...m, key: m.key + suffix, goalKey: m.goalKey + suffix })),
  pursuits: tree.pursuits.map((p) => ({ ...p, key: p.key + suffix, milestoneKey: p.milestoneKey + suffix, ...(p.after ? { after: p.after + suffix } : {}) })),
  weekTargets: [],
});

test('kept rows = pinned rows plus the month and goal each hangs from', () => {
  const old = editRow(GOOD, 'pursuits', 'p2', { effortHours: 6 });
  const k = keptRows(old);
  assert.deepEqual([k.goals.map((g) => g.key), k.milestones.map((m) => m.key), k.pursuits.map((p) => p.key)], [['g1'], ['g1m1'], ['p2']]);
});

test('same keys: the pinned edit wins over the new answer, nothing duplicated', () => {
  const old = editRow(GOOD, 'milestones', 'g1m3', { title: 'Mine' });
  const merged = mergePins({ ...GOOD, milestones: GOOD.milestones.filter((m) => m.key !== 'g1m3') }, old);
  assert.equal(merged.milestones.find((m) => m.key === 'g1m3').title, 'Mine');
  assert.equal(merged.goals.length, 2);
  assert.deepEqual(shapeErrors(merged), []);
});

test('new keys for the same things: no second goal, the pinned pursuit keeps its month, links follow the kept keys', () => {
  const old = editRow(editRow(GOOD, 'goals', 'g2', { title: 'Half marathon' }), 'pursuits', 'p2', { effortHours: 6 });
  const merged = mergePins(rekey(GOOD, 'x'), old);
  assert.deepEqual(merged.goals.map((g) => g.title), ['LLM evaluation engineer', 'Half marathon']);
  assert.equal(merged.milestones.filter((m) => m.month === '2026-12').length, 2);
  assert.deepEqual(merged.pursuits.filter((p) => p.title === 'makemore 1-2').map((p) => [p.key, p.milestoneKey, p.effortHours]), [['p2', 'g1m1', 6]]);
  assert.equal(merged.pursuits.find((p) => p.title === 'DDIA ch.1-3').milestoneKey, 'g1m1');
  assert.deepEqual(shapeErrors(merged), []);
});

test('a new row that reuses a kept key for something else gets a fresh key, and its children follow it', () => {
  const old = editRow(GOOD, 'goals', 'g2', { weeklyBudgetHours: 5 });
  const fresh = { goals: [{ ...GOOD.goals[0], key: 'g2', title: 'Learn Go' }], milestones: [{ key: 'm1', goalKey: 'g2', month: '2027-01', title: 'Tour of Go', doneWhen: '', effortHours: 10 }], pursuits: [], weekTargets: [] };
  const merged = mergePins(fresh, old);
  const go = merged.goals.find((g) => g.title === 'Learn Go');
  assert.notEqual(go.key, 'g2');
  assert.equal(merged.milestones.find((m) => m.title === 'Tour of Go').goalKey, go.key);
  assert.equal(merged.goals.find((g) => g.key === 'g2').weeklyBudgetHours, 5);
  assert.deepEqual(shapeErrors(merged), []);
});

// T7 re-grade NEW-1: a pinned week target follows its pursuit by meaning, not by key.
test('a pinned week target survives re-keyed rows and never lands on another pursuit that took its key', () => {
  const old = setWeekTarget(GOOD, 'p3', '2026-W52', 5);
  const rekeyed = mergePins(rekey(GOOD, 'x'), old);
  const target = rekeyed.weekTargets.find((t) => t.weekKey === '2026-W52');
  assert.equal(rekeyed.pursuits.find((p) => p.key === target.pursuitKey)?.title, GOOD.pursuits.find((p) => p.key === 'p3').title);
  assert.equal(target.hours, 5);
  const swapped = { ...GOOD, pursuits: GOOD.pursuits.filter((p) => p.key !== 'p3').map((p) => (p.key === 'p5' ? { ...p, key: 'p3' } : p)) };
  const merged = mergePins(swapped, old);
  const t2 = merged.weekTargets.find((t) => t.weekKey === '2026-W52');
  assert.equal(merged.pursuits.find((p) => p.key === t2.pursuitKey).title, GOOD.pursuits.find((p) => p.key === 'p3').title);
  assert.deepEqual(shapeErrors(merged), []);
});

// T7 re-grade NEW-2: a kept pursuit's prerequisite follows the prerequisite's new key.
test('a kept pursuit still comes after its prerequisite when the model re-keys the prerequisite', () => {
  const old = editRow(GOOD, 'pursuits', 'p4', { effortHours: 30 });
  const merged = mergePins(rekey(GOOD, 'x'), old);
  const p4 = merged.pursuits.find((p) => p.key === 'p4');
  assert.equal(merged.pursuits.find((p) => p.key === p4.after)?.title, GOOD.pursuits.find((p) => p.key === 'p1').title);
});
