// Coach proposals (T12, SPEC D2): typed ops add / move / schedule / done / defer, checked against the schema and existing ids;
// never delete. Applying is pure and returns the undo steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPS, validateProposal, applyProposal, undoSteps, describeOp } from '../../js/lib/proposals.js';

const TODAY = '2026-12-16';
const item = (id, date, slot, extra = {}) => ({ id, title: `task ${id}`, date, slot, hours: 1, category: 'work', notes: '', status: 'open', doneAt: null, defers: [], createdAt: 'c', updatedAt: 'c', ...extra });
const data = {
  items: [item('a', TODAY, 9), item('b', TODAY, 14, { hours: 2 }), item('inbox1', null, null), item('done1', TODAY, 7, { status: 'done' }), item('old', '2026-12-10', 10)],
  pursuits: [{ id: 'p1', title: 'Chapter 1', status: 'active' }],
};
const check = (ops) => validateProposal({ summary: 's', ops }, data, { today: TODAY });

test('the op list is exactly add, move, schedule, done, defer', () => {
  assert.deepEqual(OPS, ['add', 'move', 'schedule', 'done', 'defer']);
});

test('known-good: one of each op passes and comes back clean (unknown fields dropped)', () => {
  const r = check([
    { op: 'add', title: 'Outline ch.2', date: '2026-12-17', slot: 19, hours: 2, category: 'growth', pursuitId: 'p1', extra: 'x' },
    { op: 'move', id: 'a', date: '2026-12-16', slot: 10 },
    { op: 'schedule', id: 'inbox1', date: '2026-12-18', slot: 8 },
    { op: 'done', id: 'b' },
    { op: 'defer', id: 'old', reason: 'Low energy', toDate: '2026-12-19' },
  ]);
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
  assert.equal(r.ops[0].extra, undefined);
  assert.deepEqual(r.ops.map((o) => o.op), OPS);
});

test('delete is never allowed, under any name', () => {
  for (const op of ['delete', 'remove', 'DELETE', 'clear']) {
    const r = check([{ op, id: 'a' }]);
    assert.equal(r.ok, false, op);
    assert.match(r.errors[0], /never|not allowed/i);
  }
  assert.match(check([{ op: 'delete', id: 'a' }]).errors[0], /delete is never allowed/);
});

test('known-bad: unknown ids, wrong item state, bad fields and placements are named', () => {
  const errs = (ops) => check(ops).errors.join(' | ');
  assert.match(errs([{ op: 'move', id: 'ghost', date: TODAY, slot: 10 }]), /unknown task ghost/);
  assert.match(errs([{ op: 'done', id: 'done1' }]), /already done/);
  assert.match(errs([{ op: 'schedule', id: 'a', date: TODAY, slot: 11 }]), /not in the inbox/);
  assert.match(errs([{ op: 'move', id: 'inbox1', date: TODAY, slot: 11 }]), /in the inbox: use schedule/);
  assert.match(errs([{ op: 'move', id: 'a', date: '2026-12-15', slot: 10 }]), /in the past/);
  assert.match(errs([{ op: 'move', id: 'a', date: '16 Dec', slot: 10 }]), /date/);
  assert.match(errs([{ op: 'move', id: 'a', date: TODAY, slot: 4 }]), /06:00 and 22:00/);
  assert.match(errs([{ op: 'add', title: ' ', date: TODAY, slot: 12, hours: 1 }]), /title/);
  assert.match(errs([{ op: 'add', title: 'x', date: TODAY, slot: 12, hours: 20 }]), /hours/);
  assert.match(errs([{ op: 'add', title: 'x', date: TODAY, slot: 12, pursuitId: 'nope' }]), /unknown pursuit nope/);
  assert.match(errs([{ op: 'defer', id: 'a', reason: '', toDate: '2026-12-17' }]), /reason/);
  assert.match(errs([{ op: 'defer', id: 'a', reason: 'tired', toDate: TODAY }]), /later day/);
  assert.match(errs([{ op: 'done', id: 'a' }, { op: 'move', id: 'a', date: TODAY, slot: 11 }]), /twice/);
  assert.match(errs('nope'), /ops must be a list/);
  assert.match(errs([]), /no changes/);
});

test('the result must still pass: a move onto another open task is an overlap', () => {
  const r = check([{ op: 'move', id: 'a', date: TODAY, slot: 15 }]);
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /overlap.*task a.*task b.*15:00/);
  assert.equal(check([{ op: 'move', id: 'a', date: TODAY, slot: 7 }]).ok, true, 'a done task does not block the hour');
  assert.equal(check([{ op: 'move', id: 'b', date: TODAY, slot: 16 }, { op: 'move', id: 'a', date: TODAY, slot: 14 }]).ok, true, 'ops apply together');
});

test('apply is pure: changed and added docs, plus undo steps that restore the old docs and remove added ones', () => {
  const { ops } = check([
    { op: 'add', title: 'Outline ch.2', date: '2026-12-17', slot: 19, hours: 2, category: 'growth', pursuitId: 'p1' },
    { op: 'move', id: 'a', date: TODAY, slot: 10 },
    { op: 'done', id: 'b' },
    { op: 'defer', id: 'old', reason: 'Low energy', toDate: '2026-12-19' },
  ]);
  const before = structuredClone(data.items);
  const { writes, undo } = applyProposal(ops, data.items, 'NOW', () => 'new-1');
  assert.deepEqual(data.items, before, 'inputs untouched');
  const byId = Object.fromEntries(writes.map((d) => [d.id, d]));
  assert.deepEqual([byId['new-1'].title, byId['new-1'].pursuitId, byId['new-1'].hours, byId['new-1'].slot], ['Outline ch.2', 'p1', 2, 19]);
  assert.deepEqual([byId.a.slot, byId.b.status, byId.old.date, byId.old.defers[0].reason], [10, 'done', '2026-12-19', 'Low energy']);
  assert.deepEqual(undo, [{ remove: 'new-1' }, { put: data.items[0] }, { put: data.items[1] }, { put: data.items[4] }]);
  assert.deepEqual(undoSteps(undo), { puts: [data.items[0], data.items[1], data.items[4]], removes: ['new-1'] });
});

test('describeOp reads like the card line', () => {
  const titles = { a: 'task a', inbox1: 'task inbox1' };
  assert.equal(describeOp({ op: 'move', id: 'a', date: '2026-12-17', slot: 10 }, titles), 'Move “task a” to 2026-12-17 10:00');
  assert.equal(describeOp({ op: 'add', title: 'X', date: null, slot: null, hours: 1 }, titles), 'Add “X” to the inbox');
  assert.equal(describeOp({ op: 'defer', id: 'a', reason: 'tired', toDate: '2026-12-18' }, titles), 'Defer “task a” to 2026-12-18 (tired)');
  assert.equal(describeOp({ op: 'done', id: 'a' }, titles), 'Mark “task a” done');
});

test('T12 grade D2: a pinned task (the user placed it) is never moved, scheduled or deferred by the coach; done is fine', () => {
  const pinned = { ...data, items: [...data.items, item('pin', TODAY, 16, { pinned: true })] };
  const errs = (ops) => validateProposal({ ops }, pinned, { today: TODAY }).errors.join(' | ');
  assert.match(errs([{ op: 'move', id: 'pin', date: TODAY, slot: 20 }]), /pinned/);
  assert.match(errs([{ op: 'defer', id: 'pin', reason: 'x', toDate: '2026-12-18' }]), /pinned/);
  assert.equal(errs([{ op: 'done', id: 'pin' }]), '');
});

test('T12 grade D3: today, an hour that has already started is in the past', () => {
  const at = (slot, nowHour) => validateProposal({ ops: [{ op: 'move', id: 'a', date: TODAY, slot }] }, data, { today: TODAY, nowHour }).errors.join(' | ');
  assert.match(at(7, 10), /07:00 today has passed/);
  assert.match(at(10, 10), /10:00 today has passed/);
  assert.equal(at(11, 10), '');
  assert.match(validateProposal({ ops: [{ op: 'add', title: 'x', date: TODAY, slot: 8, hours: 1 }] }, data, { today: TODAY, nowHour: 9 }).errors[0], /passed/);
  assert.equal(at(7, undefined), '', 'without a clock only past dates are refused');
});

