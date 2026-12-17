// T3 grade findings D1-D4, D6, D8, D10: pin attribution, the pins argument, giving up, dates, unscheduled shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSchedule, llmViolations } from '../../js/lib/schedule.js';
import { greedySchedule } from '../../js/lib/greedy.js';
import * as F from './schedule.fixtures.mjs';

const codes = (vs) => vs.map((v) => v.code);
const block = (pursuitId, date, slot, hours = 1) => ({ pursuitId, date, slot, hours });
const notIn = (list) => (b) => !list.some((x) => x.pursuitId === b.pursuitId && x.date === b.date && x.slot === b.slot);

test('a pin copied twice is the LLM’s fault, not the user’s (D1)', () => {
  const dropped = [block('p1', '2026-12-17', 7, 1), block('p1', '2026-12-19', 14, 1)];
  const proposal = { blocks: [...F.GOOD_A.blocks.filter(notIn(dropped)), { ...F.PIN_OK }, { ...F.PIN_OK }], unscheduled: [] };
  const own = llmViolations(validateSchedule({ ...F.CASE_A, pins: [F.PIN_OK] }, proposal));
  assert.ok(own.some((v) => v.code === 'overlap'), JSON.stringify(own));
  assert.ok(own.some((v) => v.code === 'daily_cap'), JSON.stringify(own));
});

test('a prerequisite placed after a pinned dependent block is the LLM’s fault when it could fit before (D1)', () => {
  const pin = block('c2', '2026-12-17', 21, 1);
  const proposal = { blocks: [block('c1', '2026-12-18', 19, 2), block('c1', '2026-12-19', 9, 1), pin, block('c2', '2026-12-20', 9, 1)], unscheduled: [] };
  const own = llmViolations(validateSchedule({ ...F.CASE_PREREQ, pins: [pin] }, proposal));
  assert.deepEqual(codes(own), ['prerequisite']);
});

test('greedy finishes a prerequisite before a pinned dependent block', () => {
  const pin = block('c2', '2026-12-17', 21, 1);
  const input = { ...F.CASE_PREREQ, pins: [pin] };
  assert.deepEqual(validateSchedule(input, greedySchedule(input)), []);
});

test('the pins argument is honoured by both functions (D2)', () => {
  assert.deepEqual(codes(validateSchedule(F.CASE_A, F.GOOD_A, [F.PIN_OK])), ['pin_moved']);
  assert.ok(greedySchedule(F.CASE_A, [F.PIN_OK]).blocks.some((b) => b.slot === 21 && b.date === '2026-12-16' && b.pursuitId === 'p1'));
});

test('pins over a pursuit’s effort are the user’s doing: greedy adds nothing and is not blamed (D3)', () => {
  const pins = [block('p2', '2026-12-19', 9, 2), block('p2', '2026-12-20', 9, 2), block('p2', '2026-12-21', 19, 2)];
  const input = { ...F.CASE_A, pins };
  const out = greedySchedule(input);
  const v = validateSchedule(input, out);
  assert.deepEqual(v.map((x) => [x.code, x.pin]), [['overscheduled', true]]);
  assert.deepEqual(llmViolations(v), []);
});

test('giving up on a feasible case is a violation; an honest shortfall on an infeasible case is not (D4)', () => {
  const lazy = { blocks: [], unscheduled: [{ pursuitId: 'p1', hours: 6 }, { pursuitId: 'p2', hours: 4 }] };
  assert.deepEqual(codes(validateSchedule(F.CASE_A, lazy)), ['gave_up']);
  const honest = greedySchedule(F.CASE_C_INFEASIBLE);
  assert.deepEqual(validateSchedule(F.CASE_C_INFEASIBLE, honest), []);
  const [first, ...rest] = honest.blocks;
  const less = { blocks: rest, unscheduled: [...honest.unscheduled, { pursuitId: first.pursuitId, hours: first.hours }] };
  assert.ok(codes(validateSchedule(F.CASE_C_INFEASIBLE, less)).includes('gave_up'));
});

test('a pin moved by one hour is reported as pin_moved (D10)', () => {
  const moved = { blocks: [...F.GOOD_A.blocks.slice(0, 1), block('p1', '2026-12-16', 19, 1), block('p1', '2026-12-16', 20, 1), ...F.GOOD_A.blocks.slice(2)], unscheduled: [] };
  const v = validateSchedule({ ...F.CASE_A, pins: [block('p1', '2026-12-16', 21, 1)] }, moved);
  assert.deepEqual(codes(v), ['pin_moved']);
});

test('impossible calendar dates are malformed (D6)', () => {
  const at = (date) => ({ blocks: [block('p1', date, 19, 1)], unscheduled: [] });
  assert.deepEqual(codes(validateSchedule(F.CASE_A, at('2026-12-32'))), ['shape']);
  assert.deepEqual(codes(validateSchedule(F.CASE_A, at('2026-02-30'))), ['shape']);
});

test('unscheduled needs whole hours and known pursuits (D8)', () => {
  const short = (u) => validateSchedule(F.CASE_A, { blocks: F.GOOD_A.blocks, unscheduled: [u] });
  ['0x6', true, 5.5, -1].forEach((hours) => assert.deepEqual(codes(short({ pursuitId: 'p1', hours })), ['shape'], String(hours)));
  assert.ok(codes(short({ pursuitId: 'ghost', hours: 1 })).includes('unknown_pursuit'));
});

test('a pursuit id like "constructor" is unknown, not a built-in (T3 re-grade N1)', () => {
  const proposal = { blocks: [...F.GOOD_A.blocks, block('constructor', '2026-12-20', 14, 1)], unscheduled: [] };
  assert.ok(codes(validateSchedule(F.CASE_A, proposal)).includes('unknown_pursuit'));
});

test('input errors are never the LLM’s fault and have their own check row (T3 re-grade N4)', async () => {
  const { checkSummary } = await import('../../js/lib/schedule.js');
  const input = { ...F.CASE_A, dailyCapHours: 2.5 };
  const v = validateSchedule(input, F.GOOD_A);
  assert.deepEqual(llmViolations(v), []);
  const rows = checkSummary(input, F.GOOD_A, v);
  assert.equal(rows[0].id, 'input');
  assert.equal(rows[0].ok, false);
  assert.ok(rows.find((r) => r.id === 'effort').ok);
});

test('gave_up names the pursuits that got fewer hours than fit (T3 re-grade N5)', () => {
  const lazy = { blocks: F.GOOD_A.blocks.filter((b) => b.pursuitId === 'p1'), unscheduled: [{ pursuitId: 'p2', hours: 4 }] };
  const [g] = validateSchedule(F.CASE_A, lazy).filter((v) => v.code === 'gave_up');
  assert.deepEqual(g.pursuits, [{ pursuitId: 'p2', placed: 0, fits: 4 }]);
  assert.match(g.message, /p2/);
});
