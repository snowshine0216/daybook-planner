// Roadmap shape errors (T7 grade S2): every message names the row by its title in plain words and carries a path,
// so the row turns red; no internal keys in the text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shapeErrors } from '../../js/lib/roadmap-shape.js';
import { GOOD } from './roadmap.fixtures.mjs';

const KEY = /\b(g\d|g\dm\d|p\d|m\d)\b/;

test('a goal with a weekly budget of 0 is named by title, with its path', () => {
  const tree = { ...GOOD, goals: GOOD.goals.map((g) => (g.key === 'g2' ? { ...g, weeklyBudgetHours: 0 } : g)) };
  const [e] = shapeErrors(tree);
  assert.equal(e.message, 'Goal “Half marathon” needs a weekly budget of 1-84h');
  assert.deepEqual(e.path, { goal: 'g2' });
});

test('a pursuit with a bad effort and a milestone with no title say what is missing, never the key', () => {
  const tree = { ...GOOD, milestones: GOOD.milestones.map((m) => (m.key === 'g1m3' ? { ...m, title: ' ' } : m)),
    pursuits: GOOD.pursuits.map((p) => (p.key === 'p2' ? { ...p, effortHours: 0, deadline: '' } : p)) };
  const msgs = shapeErrors(tree).map((e) => e.message);
  assert.deepEqual(msgs, ['The 2027-02 milestone of “LLM evaluation engineer” needs a title', 'Pursuit “makemore 1-2” needs effort of 1-1000h and a deadline']);
  msgs.forEach((m) => assert.doesNotMatch(m, KEY));
});

test('a week target names its pursuit and week', () => {
  const tree = { ...GOOD, weekTargets: [{ weekKey: '2026-W52', pursuitKey: 'p1', hours: -3 }] };
  const [e] = shapeErrors(tree);
  assert.equal(e.message, 'The 2026-W52 target for “DDIA ch.1-3” needs 0-84h');
  assert.deepEqual(e.path, { pursuit: 'p1' });
});

test('a row linked to nothing says so in words', () => {
  const tree = { ...GOOD, pursuits: [...GOOD.pursuits, { ...GOOD.pursuits[0], key: 'p9', title: 'Orphan', milestoneKey: 'nope' }] };
  const [e] = shapeErrors(tree);
  assert.equal(e.message, 'Pursuit “Orphan” needs a month to belong to');
});
