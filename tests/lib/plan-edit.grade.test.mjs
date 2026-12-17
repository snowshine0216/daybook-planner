// T6 grade fixes (pure): no-op edits, bad drop targets, undo covers free time, deleted pursuits, pin problems in plain words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveBlock, resizeBlock, applyEdit, applyFree, undoEdit, dropPursuits, pinIssues } from '../../js/lib/plan-edit.js';
import * as F from './schedule.fixtures.mjs';

const P = { blocks: F.GOOD_A.blocks.map((b) => ({ ...b })), unscheduled: [] };
const ready = () => ({ status: 'ready', input: F.CASE_A, free: { byDay: [], overrides: {}, edits: {} }, result: { source: 'llm', proposal: P, violations: [] } });

test('S1: a drop without a date or hour changes nothing (no malformed pin)', () => {
  assert.equal(moveBlock(F.CASE_A, P, 1, { date: null, slot: null }), P);
  assert.equal(moveBlock(F.CASE_A, P, 1, { date: '2026-12-18', slot: Number.NaN }), P);
  assert.equal(moveBlock(F.CASE_A, P, 99, { date: '2026-12-18', slot: 20 }), P);
});

test('N2: a move to the same place or a resize that clamps to the same length is a no-op: no pin, no undo step', () => {
  const b = P.blocks[1];
  assert.equal(moveBlock(F.CASE_A, P, 1, { date: b.date, slot: b.slot }), P);
  const one = { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 23, hours: 1 }], unscheduled: [] };
  assert.equal(resizeBlock(F.CASE_A, one, 0, 2), one);
  assert.equal(resizeBlock(F.CASE_A, one, 0, 0), one);
  const a = ready();
  assert.equal(applyEdit(a, P), a);
});

test('N3: undo covers free-time toggles too (one stack per screen)', () => {
  const a = ready();
  const input = { ...F.CASE_A, overrides: { '2026-12-16': [] } };
  const free = { ...a.free, edits: { '2026-12-16': [] } };
  const toggled = applyFree(a, free, input);
  assert.deepEqual([toggled.free, toggled.input, toggled.edited, toggled.history.length], [free, input, true, 1]);
  assert.ok(toggled.result.violations.some((v) => v.code === 'outside_availability'));
  const back = undoEdit(toggled);
  assert.deepEqual([back.free, back.input, back.history.length], [a.free, F.CASE_A, 0]);
  assert.deepEqual(back.result.violations, []);
});

test('S4: blocks of a deleted pursuit are dropped (and the input loses it); nothing to drop → same proposal', () => {
  const input = { ...F.CASE_A, pursuits: F.CASE_A.pursuits.filter((p) => p.id !== 'p2') };
  const next = dropPursuits(input, P, new Set(['p1']));
  assert.ok(next.blocks.length < P.blocks.length);
  assert.ok(next.blocks.every((b) => b.pursuitId === 'p1'));
  assert.equal(dropPursuits(F.CASE_A, P, new Set(['p1', 'p2'])), P);
});

test('S2: pin problems are named in plain words with the pursuit title and the time', () => {
  const pursuits = [{ id: 'p1', title: 'DDIA' }];
  const pin = { pursuitId: 'p1', date: '2026-12-22', slot: 7, hours: 1 };
  assert.deepEqual(pinIssues([pin], pursuits), []);
  const twice = pinIssues([pin, pin], pursuits);
  assert.equal(twice.length, 1);
  assert.match(twice[0], /two “DDIA” blocks.*12-22.*07:00/i);
  assert.match(pinIssues([{ ...pin, pursuitId: 'gone' }], pursuits)[0], /no longer in your pursuits/);
  assert.match(pinIssues([{ ...pin, date: null }], pursuits)[0], /has no day or hour/);
});
