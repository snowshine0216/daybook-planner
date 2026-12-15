import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, newPursuit, editPursuit, pursuitProblems, pursuitProgress, toScheduleInput } from '../../js/lib/pursuits.js';

const NOW = '2026-12-16T02:00:00.000Z';
const base = { kind: 'book', title: '  Read DDIA ch.1-3 ', effortHours: 6, deadline: '2026-12-22', minSession: 1, maxSession: 2, resources: ['https://dataintensive.net/'] };

test('newPursuit normalizes fields and stamps id and times', () => {
  const p = newPursuit(base, NOW, 'pur-1');
  assert.deepEqual(p, { id: 'pur-1', kind: 'book', title: 'Read DDIA ch.1-3', effortHours: 6, deadline: '2026-12-22', minSession: 1, maxSession: 2,
    resources: ['https://dataintensive.net/'], prerequisites: [], goalId: null, milestoneId: null, notes: '', status: 'active', pinned: false, createdAt: NOW, updatedAt: NOW });
  assert.ok(KINDS.includes('course') && KINDS.includes('other'));
});

test('bad values are clamped or cleared, never kept', () => {
  const p = newPursuit({ kind: 'podcast', title: 'x', effortHours: '2.6', deadline: '2026-02-30', minSession: 5, maxSession: 2, resources: [' a ', 'a', '', 7] }, NOW, 'p');
  assert.deepEqual([p.kind, p.effortHours, p.deadline, p.minSession, p.maxSession, p.resources], ['other', 3, null, 5, 5, ['a']]);
  assert.equal(newPursuit({ title: 'y', effortHours: 'lots' }, NOW, 'q').effortHours, 1);
  assert.equal(newPursuit({ title: 'z', effortHours: 99999 }, NOW, 'r').effortHours, 1000);
});

test('editPursuit keeps id and createdAt, re-normalizes, bumps updatedAt', () => {
  const p = newPursuit(base, NOW, 'pur-1');
  const e = editPursuit(p, { effortHours: 8, kind: 'nope', id: 'hijack', createdAt: 'x' }, '2026-12-17T00:00:00.000Z');
  assert.deepEqual([e.id, e.createdAt, e.effortHours, e.kind, e.updatedAt], ['pur-1', NOW, 8, 'other', '2026-12-17T00:00:00.000Z']);
  assert.equal(p.effortHours, 6, 'argument not mutated');
});

test('pursuitProblems lists what blocks saving', () => {
  assert.deepEqual(pursuitProblems(newPursuit(base, NOW, 'a')), []);
  assert.deepEqual(pursuitProblems(newPursuit({ ...base, title: ' ', deadline: null }, NOW, 'b')), ['title is empty', 'deadline is missing']);
});

test('progress = done hours of linked items; planned = open dated hours', () => {
  const p = newPursuit(base, NOW, 'pur-1');
  const items = [
    { id: 'i1', pursuitId: 'pur-1', status: 'done', date: '2026-12-16', slot: 19, hours: 2 },
    { id: 'i2', pursuitId: 'pur-1', status: 'open', date: '2026-12-17', slot: 19, hours: 2 },
    { id: 'i3', pursuitId: 'pur-1', status: 'open', date: null, slot: null, hours: 1 },
    { id: 'i4', pursuitId: 'other', status: 'done', date: '2026-12-16', slot: 7, hours: 1 },
    { id: 'i5', status: 'done', date: '2026-12-16', slot: 8, hours: 1 },
  ];
  assert.deepEqual(pursuitProgress(p, items), { done: 2, planned: 2, remaining: 4, pct: 33 });
  assert.deepEqual(pursuitProgress({ ...p, effortHours: 1 }, items).pct, 100);
});

test('toScheduleInput maps active pursuits with a deadline to scheduler pursuits (remaining hours, first prerequisite)', () => {
  const a = newPursuit(base, NOW, 'a');
  const b = newPursuit({ ...base, title: 'B', prerequisites: ['a'] }, NOW, 'b');
  const c = newPursuit({ ...base, title: 'C', deadline: null }, NOW, 'c');
  const items = [{ id: 'i1', pursuitId: 'a', status: 'done', date: '2026-12-15', slot: 19, hours: 2 }];
  assert.deepEqual(toScheduleInput([a, b, c, { ...a, id: 'd', status: 'done' }], items), [
    { id: 'a', title: 'Read DDIA ch.1-3', effortHours: 4, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
    { id: 'b', title: 'B', effortHours: 6, deadline: '2026-12-22', minSession: 1, maxSession: 2, after: 'a' },
  ]);
});

test('a deadline before today is a problem when today is given (T4 grade S3)', () => {
  const p = newPursuit({ ...base, deadline: '2026-12-01' }, NOW, 'old');
  assert.deepEqual(pursuitProblems(p), []);
  assert.deepEqual(pursuitProblems(p, '2026-12-16'), ['deadline is in the past']);
});
