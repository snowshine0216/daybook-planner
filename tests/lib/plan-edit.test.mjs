// T6 manual editing (pure): every hand edit pins the block; effort is re-accounted; free time edits per day or per date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveBlock, resizeBlock, addBlock, removeBlock, pinsOf, markPins, applyEdit, undoEdit, revalidate } from '../../js/lib/plan-edit.js';
import { validateSchedule, llmViolations } from '../../js/lib/schedule.js';
import * as F from './schedule.fixtures.mjs';

const P = { blocks: F.GOOD_A.blocks.map((b) => ({ ...b })), unscheduled: [] };

test('moving a block pins it at its new place; the rest is untouched; the input is not mutated', () => {
  const next = moveBlock(F.CASE_A, P, 1, { date: '2026-12-18', slot: 20 });
  assert.deepEqual(next.blocks[1], { pursuitId: 'p1', date: '2026-12-18', slot: 20, hours: 2, pinned: true });
  assert.deepEqual(pinsOf(next), [{ pursuitId: 'p1', date: '2026-12-18', slot: 20, hours: 2 }]);
  assert.equal(P.blocks[1].date, '2026-12-16');
});

test('a move onto a busy hour is a pin-caused violation: shown to the user, not blamed on the model', () => {
  const next = moveBlock(F.CASE_A, P, 1, { date: '2026-12-17', slot: 19 });
  const v = validateSchedule(F.CASE_A, next, pinsOf(next));
  assert.ok(v.some((x) => x.code === 'overlap' && x.pin));
  assert.ok(llmViolations(v).every((x) => x.code !== 'overlap'));
});

test('resize clamps to 1..12 and the day end, and pins', () => {
  const r = resizeBlock(F.CASE_A, P, 0, 30);
  assert.deepEqual([r.blocks[0].hours, r.blocks[0].pinned], [12, true]);
  assert.equal(resizeBlock(F.CASE_A, { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 22, hours: 1 }], unscheduled: [] }, 0, 5).blocks[0].hours, 2);
});

test('adding and removing blocks re-accounts effort, so a hand edit never reads as "effort unaccounted"', () => {
  const removed = removeBlock(F.CASE_A, P, 0);
  assert.equal(removed.blocks.length, P.blocks.length - 1);
  assert.deepEqual(removed.unscheduled, [{ pursuitId: 'p2', hours: 1, reason: 'left out by you' }]);
  const codes = validateSchedule(F.CASE_A, removed, pinsOf(removed)).map((x) => x.code);
  assert.ok(!codes.includes('effort_unaccounted'), codes.join());
  const added = addBlock(F.CASE_A, removed, { pursuitId: 'p2', date: '2026-12-20', slot: 9, hours: 1 });
  assert.deepEqual(added.unscheduled, []);
  assert.equal(added.blocks.at(-1).pinned, true);
});

test('removing a pinned block drops its pin', () => {
  const pinned = moveBlock(F.CASE_A, P, 1, { date: '2026-12-18', slot: 20 });
  assert.deepEqual(pinsOf(removeBlock(F.CASE_A, pinned, 1)), []);
});

test('markPins flags proposal blocks that match the pins, one to one', () => {
  const pins = [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2 }];
  const m = markPins(P, pins);
  assert.equal(m.blocks.filter((b) => b.pinned).length, 1);
  assert.equal(m.blocks[1].pinned, true);
  assert.equal(P.blocks[1].pinned, undefined);
  assert.deepEqual(markPins(P, [...pins, ...pins]).blocks.filter((b) => b.pinned).length, 1);
});

const ready = () => ({ status: 'ready', input: F.CASE_A, result: { source: 'llm', proposal: P, violations: [] } });

test('applyEdit re-runs the checks with the current pins and keeps an undo stack', () => {
  const a = applyEdit(ready(), moveBlock(F.CASE_A, P, 1, { date: '2026-12-17', slot: 19 }));
  assert.ok(a.result.violations.some((x) => x.code === 'overlap' && x.pin));
  assert.equal(a.edited, true);
  assert.equal(a.history.length, 1);
  const back = undoEdit(a);
  assert.deepEqual(back.result.proposal, P);
  assert.deepEqual(back.result.violations, validateSchedule(F.CASE_A, P, []));
  assert.equal(back.history.length, 0);
  assert.equal(undoEdit(back), back);
});

test('revalidate swaps the input (free time changed) and re-runs the checks', () => {
  const input = { ...F.CASE_A, overrides: { '2026-12-16': [] } };
  const a = revalidate(ready(), input);
  assert.equal(a.input, input);
  assert.ok(a.result.violations.some((x) => x.code === 'outside_availability'));
});

test('checkSummary marks a red check as yours when only your pinned blocks cause it', async () => {
  const { checkSummary } = await import('../../js/lib/schedule.js');
  const next = moveBlock(F.CASE_A, P, 1, { date: '2026-12-17', slot: 19 });
  const rows = checkSummary(F.CASE_A, next, validateSchedule(F.CASE_A, next, pinsOf(next)));
  assert.deepEqual(rows.find((r) => r.id === 'busy').yours, true);
  const llm = checkSummary(F.CASE_A, next, validateSchedule(F.CASE_A, next, []));
  assert.equal(llm.find((r) => r.id === 'busy').yours, false);
  assert.equal(rows.find((r) => r.id === 'deadline').yours, false);
});
