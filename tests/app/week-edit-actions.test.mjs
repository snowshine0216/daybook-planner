// Week edit actions (T6) with fake deps: every edit re-runs the checks; free time saves to the availability record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWeekEditActions } from '../../js/app/week-edit-actions.js';
import { buildScheduleInput } from '../../js/lib/plan-flow.js';
import { availabilityOf } from '../../js/lib/free-time.js';
import { DEFAULT_TEMPLATE } from '../../js/lib/plan-flow.js';

const PURSUITS = [{ id: 'p1', title: 'DDIA', status: 'active', kind: 'book', effortHours: 3, deadline: '2026-12-22', minSession: 1, maxSession: 2, prerequisites: [], resources: [] }];
const ITEMS = [{ id: 'i1', title: 'Dinner', date: '2026-12-17', slot: 19, hours: 2, status: 'open' }];
const PROPOSAL = { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2 }, { pursuitId: 'p1', date: '2026-12-18', slot: 19, hours: 1 }], unscheduled: [] };

const harness = () => {
  const free = availabilityOf([], DEFAULT_TEMPLATE);
  const input = buildScheduleInput({ today: '2026-12-16', nowHour: 10, pursuits: PURSUITS, items: ITEMS, template: { byDay: free.byDay, dailyCapHours: 3 } });
  const arrangement = { status: 'ready', mode: 'move', cap: 3, free, input, result: { source: 'llm', proposal: PROPOSAL, violations: [] } };
  const box = { state: { today: '2026-12-16', nowHour: 10, pursuits: PURSUITS, items: ITEMS, arrangement }, puts: [], toasts: [] };
  const deps = {
    getState: () => box.state,
    setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (n, d) => { box.puts.push([n, d]); return true; }, toast: (m) => box.toasts.push(m), now: () => '2026-12-16T02:00:00.000Z',
  };
  return { box, e: createWeekEditActions(deps) };
};
const codes = (box) => box.state.arrangement.result.violations.map((v) => v.code);

test('move onto a busy hour shows a pinned overlap; moving it back is green again', () => {
  const { box, e } = harness();
  e.move(0, { date: '2026-12-17', slot: 19 });
  assert.ok(codes(box).includes('overlap'));
  assert.equal(box.state.arrangement.result.proposal.blocks[0].pinned, true);
  e.move(0, { date: '2026-12-16', slot: 19 });
  assert.deepEqual(codes(box), []);
  assert.equal(box.state.arrangement.history.length, 2);
});

test('resize, remove, add (selected pursuit, its min session) and undo', () => {
  const { box, e } = harness();
  e.resize(1, 2);
  assert.equal(box.state.arrangement.result.proposal.blocks[1].hours, 2);
  e.remove(1);
  assert.equal(box.state.arrangement.result.proposal.blocks.length, 1);
  e.add('p1', '2026-12-19', 9);
  assert.deepEqual(box.state.arrangement.result.proposal.blocks.at(-1), { pursuitId: 'p1', date: '2026-12-19', slot: 9, hours: 1, pinned: true });
  e.undo();
  assert.equal(box.state.arrangement.result.proposal.blocks.length, 1);
  e.setMode('free');
  assert.equal(box.state.arrangement.mode, 'free');
});

test('toggling free time re-runs the checks against the new free time', () => {
  const { box, e } = harness();
  e.toggleFree('2026-12-16', 19);
  assert.ok(codes(box).includes('outside_availability'));
  assert.deepEqual(box.state.arrangement.free.edits, { '2026-12-16': [[7, 8], [20, 22]] });
  e.toggleFree('2026-12-16', 19);
  assert.deepEqual(codes(box), []);
});

test('saving free time: this week only → date overrides; weekly template → per-day; edits cleared', async () => {
  const { box, e } = harness();
  e.toggleFree('2026-12-18', 8);
  await e.saveFree('week');
  assert.deepEqual(box.puts[0][1].overrides, { '2026-12-18': [[7, 9], [19, 22]] });
  assert.deepEqual(box.state.arrangement.free.edits, {});
  e.toggleFree('2026-12-19', 8);
  await e.saveFree('template');
  const rec = box.puts[1][1];
  assert.deepEqual([rec.id, rec.byDay[6]], ['availability', [[8, 12], [14, 18]]]);
  assert.equal(rec.updatedAt, '2026-12-16T02:00:00.000Z');
});

test('V2 B4: proposal grid accepts 15-min moves, respects displayHours.from and keeps ranges[] in saveFree', async () => {
  const { box, e } = harness();
  box.state.displayHours = { from: 4, to: 24 };
  box.state.arrangement.free.ranges = [{ id: 'r1', label: 'Holiday', from: '2026-12-21', to: '2026-12-22', byDay: { 1: [['10:00', '12:00']] } }];
  e.move(0, { date: '2026-12-17', slot: 4, startMin: 255 });
  assert.equal(box.state.arrangement.result.proposal.blocks[0].startMin, 255);
  e.toggleFree('2026-12-18', 8);
  await e.saveFree('week');
  assert.equal(box.state.arrangement.free.ranges.length, 1);
});
