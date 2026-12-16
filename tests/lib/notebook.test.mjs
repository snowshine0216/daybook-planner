import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newNote, editNote } from '../../js/lib/notes.js';
import { KINDS, kindOf, cleanLink, linkValue, parseLink, linkTargets, linkLabels, notesForGoal, filterNotebook, goalFilters } from '../../js/lib/notebook.js';

const NOW = '2026-12-16T09:00:00.000Z';
const data = {
  goals: [
    { id: 'g1', kind: 'outcome', title: 'Thesis' },
    { id: 'g2', kind: 'outcome', title: 'Spanish A2' },
    { id: 'wk', period: 'week', key: '2026-12-14', title: 'old week goal' },
  ],
  pursuits: [
    { id: 'p1', goalId: 'g1', title: 'Write chapter 1', status: 'active' },
    { id: 'p2', goalId: 'g2', title: 'Grammar drills', status: 'active' },
    { id: 'p3', goalId: 'g1', title: 'Old outline', status: 'done' },
  ],
  items: [
    { id: 'i1', title: 'Draft intro', date: '2026-12-16', pursuitId: 'p1' },
    { id: 'i2', title: 'Groceries', date: '2026-12-16' },
    { id: 'i3', title: 'Tomorrow thing', date: '2026-12-17' },
  ],
};
const note = (id, kind, link, date = '2026-12-16', text = `note ${id}`) => newNote({ text, date, kind, link }, `${date}T0${id.length}:00:00Z`, id);

test('kinds: thought, learning, question; old notes without kind read as thought', () => {
  assert.deepEqual(KINDS, ['thought', 'learning', 'question']);
  assert.equal(kindOf({ text: 'x' }), 'thought');
  assert.equal(kindOf({ kind: 'learning' }), 'learning');
  assert.equal(kindOf({ kind: 'nonsense' }), 'thought');
});

test('newNote stores kind and link; bad values fall back to thought / null', () => {
  const n = newNote({ text: 'Spaced repetition works #study', date: '2026-12-16', kind: 'learning', link: { type: 'goal', id: 'g1' } }, NOW, 'n1');
  assert.equal(n.kind, 'learning');
  assert.deepEqual(n.link, { type: 'goal', id: 'g1' });
  assert.deepEqual(n.tags, ['study']);
  const bad = newNote({ text: 'x', date: '2026-12-16', kind: 'rant', link: { type: 'review', id: 'r' } }, NOW, 'n2');
  assert.equal(bad.kind, 'thought');
  assert.equal(bad.link, null);
  assert.equal(newNote({ text: 'x', date: '2026-12-16' }, NOW, 'n3').link, null);
});

test('editNote can change kind and link and keeps the rest; omitted fields stay', () => {
  const n = note('n1', 'thought', null);
  const e = editNote(n, 'now a learning', NOW, { kind: 'learning', link: { type: 'pursuit', id: 'p1' } });
  assert.equal(e.kind, 'learning');
  assert.deepEqual(e.link, { type: 'pursuit', id: 'p1' });
  assert.equal(e.id, 'n1');
  assert.equal(e.createdAt, n.createdAt);
  const same = editNote(e, 'text only', NOW);
  assert.equal(same.kind, 'learning');
  assert.deepEqual(same.link, { type: 'pursuit', id: 'p1' });
  assert.equal(n.kind, 'thought', 'the original is not mutated');
});

test('cleanLink / linkValue / parseLink round-trip; ids may contain colons', () => {
  assert.equal(cleanLink(null), null);
  assert.equal(cleanLink({ type: 'goal' }), null);
  assert.equal(cleanLink({ type: 'goal', id: 'g1', extra: 1 }).extra, undefined);
  assert.equal(linkValue(null), '');
  assert.equal(linkValue({ type: 'item', id: 'a:b' }), 'item:a:b');
  assert.deepEqual(parseLink('item:a:b'), { type: 'item', id: 'a:b' });
  assert.equal(parseLink(''), null);
  assert.equal(parseLink('weird:x'), null);
});

test('linkTargets: outcome goals, active pursuits, tasks of the given day', () => {
  const t = linkTargets(data, '2026-12-16');
  assert.deepEqual(t.map((g) => g.group), ['Goals', 'Pursuits', 'Tasks']);
  assert.deepEqual(t[0].options.map((o) => o.value), ['goal:g1', 'goal:g2']);
  assert.deepEqual(t[1].options.map((o) => o.value), ['pursuit:p1', 'pursuit:p2']);
  assert.deepEqual(t[2].options.map((o) => o.value), ['item:i1', 'item:i2']);
  assert.deepEqual(linkTargets({ goals: [], pursuits: [], items: [] }, '2026-12-16'), []);
});

test('linkTargets keeps the current link even when it is no longer offered', () => {
  const t = linkTargets(data, '2026-12-16', { type: 'pursuit', id: 'p3' });
  assert.ok(t[1].options.some((o) => o.value === 'pursuit:p3'));
});

test('linkLabels names every link; a removed target says so', () => {
  const labels = linkLabels(data);
  assert.equal(labels['goal:g1'], 'Goal · Thesis');
  assert.equal(labels['pursuit:p3'], 'Pursuit · Old outline');
  assert.equal(labels['item:i3'], 'Task · Tomorrow thing');
  assert.equal(labels['goal:gone'], undefined);
});

test('notesForGoal: linked to the goal, to its pursuits, or to tasks of its pursuits; newest first', () => {
  const notes = [
    note('a', 'learning', { type: 'goal', id: 'g1' }, '2026-12-10'),
    note('b', 'question', { type: 'pursuit', id: 'p1' }, '2026-12-12'),
    note('c', 'thought', { type: 'item', id: 'i1' }, '2026-12-16'),
    note('d', 'learning', { type: 'goal', id: 'g2' }, '2026-12-16'),
    note('e', 'thought', null, '2026-12-16'),
  ];
  assert.deepEqual(notesForGoal(notes, data.goals[0], data).map((n) => n.id), ['c', 'b', 'a']);
  assert.deepEqual(notesForGoal(notes, data.goals[1], data).map((n) => n.id), ['d']);
});

test('filterNotebook: by kind, by goal, unlinked, tag and text together', () => {
  const notes = [
    note('a', 'learning', { type: 'goal', id: 'g1' }, '2026-12-10', 'Outlines first #method'),
    note('b', 'question', { type: 'pursuit', id: 'p1' }, '2026-12-12', 'How long per chapter?'),
    note('c', 'learning', null, '2026-12-16', 'Sleep matters #method'),
    { id: 'old', text: 'legacy thought', date: '2026-12-01', tags: [], createdAt: '2026-12-01T00:00:00Z' },
  ];
  const ids = (f) => filterNotebook(notes, f, data).map((n) => n.id);
  assert.deepEqual(ids({}), ['a', 'b', 'c', 'old']);
  assert.deepEqual(ids({ kind: 'learning' }), ['a', 'c']);
  assert.deepEqual(ids({ kind: 'thought' }), ['old']);
  assert.deepEqual(ids({ link: 'goal:g1' }), ['a', 'b']);
  assert.deepEqual(ids({ link: 'none' }), ['c', 'old']);
  assert.deepEqual(ids({ kind: 'learning', tag: 'method', query: 'outline' }), ['a']);
});

test('goalFilters lists outcome goals for the Notebook filter', () => {
  assert.deepEqual(goalFilters(data.goals), [{ value: 'goal:g1', label: 'Thesis' }, { value: 'goal:g2', label: 'Spanish A2' }]);
});
