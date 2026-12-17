// T6 grade fixes in the week edit actions: past drops (S3), deleted pursuits (S4), keyboard moves (S5), undo of free time (N3),
// a block cut at midnight is said (N4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWeekEditActions } from '../../js/app/week-edit-actions.js';
import { buildScheduleInput, DEFAULT_TEMPLATE } from '../../js/lib/plan-flow.js';
import { availabilityOf } from '../../js/lib/free-time.js';

const P = (id, title) => ({ id, title, status: 'active', kind: 'book', effortHours: 3, deadline: '2026-12-22', minSession: 1, maxSession: 2, prerequisites: [], resources: [] });
const PURSUITS = [P('p1', 'DDIA'), P('p2', 'Makemore')];
const PROPOSAL = { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2 }, { pursuitId: 'p2', date: '2026-12-18', slot: 19, hours: 2, pinned: true },
  { pursuitId: 'p2', date: '2026-12-19', slot: 9, hours: 1 }], unscheduled: [] };

const harness = () => {
  const free = availabilityOf([], DEFAULT_TEMPLATE);
  const input = buildScheduleInput({ today: '2026-12-16', nowHour: 10, pursuits: PURSUITS, items: [], template: { byDay: free.byDay, dailyCapHours: 3 } });
  const arrangement = { status: 'ready', mode: 'move', cap: 3, free, input, history: [], result: { source: 'llm', proposal: PROPOSAL, violations: [] } };
  const box = { state: { today: '2026-12-16', nowHour: 10, pursuits: PURSUITS, items: [], arrangement }, toasts: [] };
  const deps = { getState: () => box.state, setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async () => true, toast: (m) => box.toasts.push(m), now: () => '2026-12-16T02:00:00.000Z' };
  return { box, e: createWeekEditActions(deps) };
};
const blocks = (box) => box.state.arrangement.result.proposal.blocks;

test('S3: a drop onto a past hour today (or outside the 7 days) changes nothing', () => {
  const { box, e } = harness();
  e.move(0, { date: '2026-12-16', slot: 8 });
  e.move(0, { date: '2026-12-16', slot: 10 });
  e.move(0, { date: '2026-12-30', slot: 19 });
  assert.equal(box.state.arrangement.result.proposal, PROPOSAL);
  assert.equal(box.state.arrangement.history.length, 0);
});

test('N4: a block moved late enough to be cut at midnight says so', () => {
  const { box, e } = harness();
  e.move(0, { date: '2026-12-17', slot: 23 });
  assert.equal(blocks(box)[0].hours, 1);
  assert.match(box.toasts.at(-1), /shortened to 1h/i);
});

test('S5: keyboard shift moves a block by an hour or a day, inside the grid and the 7 days only', () => {
  const { box, e } = harness();
  e.shift(0, 0, 1);
  assert.deepEqual([blocks(box)[0].date, blocks(box)[0].slot], ['2026-12-16', 20]);
  e.shift(0, 1, 0);
  assert.deepEqual([blocks(box)[0].date, blocks(box)[0].slot], ['2026-12-17', 20]);
  e.shift(2, 0, -4);
  assert.equal(blocks(box)[2].slot, 9, 'no move above 06:00');
  e.shift(0, -1, 0);
  e.shift(0, -1, 0);
  assert.equal(blocks(box)[0].date, '2026-12-16', 'no move before today');
});

test('N3: undo after a free-time toggle restores the free time', () => {
  const { box, e } = harness();
  const before = box.state.arrangement.free;
  e.toggleFree('2026-12-16', 19);
  assert.equal(box.state.arrangement.history.length, 1);
  e.undo();
  assert.deepEqual(box.state.arrangement.free, before);
  assert.ok(!box.state.arrangement.result.violations.some((v) => v.code === 'outside_availability'));
});

test('S4: deleting a pursuit drops its blocks (pinned or not) from the open proposal and says how many', () => {
  const { box, e } = harness();
  box.state = { ...box.state, pursuits: [PURSUITS[0]] };
  const gone = e.forgetPursuit('p2');
  assert.deepEqual(blocks(box).map((b) => b.pursuitId), ['p1']);
  assert.ok(box.state.arrangement.input.pursuits.every((p) => p.id === 'p1'));
  assert.equal(gone, 2, 'the caller says it, in one toast with the delete (T6 re-grade)');
  // T6 re-grade should-fix: no false "unknown pursuit reported short" after the delete.
  assert.ok(!box.state.arrangement.result.proposal.unscheduled.some((u) => u.pursuitId === 'p2'));
  assert.ok(!box.state.arrangement.result.violations.some((v) => /p2/.test(v.message)), JSON.stringify(box.state.arrangement.result.violations));
});
