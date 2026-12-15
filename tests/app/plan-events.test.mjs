// Plan tab wiring (T4 re-grade D1): the intake and the arrange action sets are merged into one object,
// so their names must not collide, and each Discard button must reach its own action.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlanActions } from '../../js/app/plan-actions.js';
import { createArrangeActions } from '../../js/app/arrange-actions.js';
import { planHandlers, planChange } from '../../js/app/plan-events.js';
import { createWeekEditActions } from '../../js/app/week-edit-actions.js';

const harness = () => {
  const box = { state: {
    today: '2026-12-16', pursuits: [], items: [],
    intake: { status: 'ready', drafts: [{ draftId: 'd1', title: 'A', resources: [] }], callId: 'tr_intake', traceId: 'pl_i', readyAt: '2026-12-16T02:00:00.000Z' },
    arrangement: { status: 'ready', readyAt: '2026-12-16T02:00:00.000Z', result: { traceId: 'pl_a', source: 'llm', calls: [{ id: 'tr_arr', ok: true }], proposal: { blocks: [], unscheduled: [] }, violations: [] } },
  }, outcomes: [] };
  const deps = {
    getState: () => box.state, setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async () => true, remove: async () => true, toast: () => {}, makeId: (p) => p, now: () => '2026-12-16T02:01:00.000Z', clock: () => 0,
    llm: { call: async () => ({}), outcome: async (id, o) => box.outcomes.push([id, o.user?.action]), span: async () => true },
  };
  const plan = { ...createPlanActions(deps), ...createArrangeActions(deps), week: createWeekEditActions(deps) };
  return { box, deps, h: planHandlers({ getState: deps.getState, setState: deps.setState, plan }) };
};

test('intake and arrange actions have no shared names', () => {
  const { deps } = harness();
  const shared = Object.keys(createPlanActions(deps)).filter((k) => k in createArrangeActions(deps));
  assert.deepEqual(shared, []);
});

test('intake Discard closes the drafts and reports on the intake call; the proposal stays', () => {
  const { box, h } = harness();
  h['intake-discard']({});
  assert.equal(box.state.intake, null);
  assert.equal(box.state.arrangement.status, 'ready');
  assert.deepEqual(box.outcomes, [['tr_intake', 'discarded']]);
});

test('proposal Discard clears the proposal and reports on the schedule call; the drafts stay', () => {
  const { box, h } = harness();
  h['arrange-discard']({});
  assert.equal(box.state.arrangement, null);
  assert.equal(box.state.intake.status, 'ready');
  assert.deepEqual(box.outcomes, [['tr_arr', 'discarded']]);
});

test('T7 re-grade NEW-3: a change to the cap box reaches setCap; other fields are not taken', () => {
  const seen = [];
  const change = planChange({ setCap: (v) => seen.push(v) });
  assert.equal(change({ id: 'plan-cap', value: '5' }), true);
  assert.equal(change({ id: 'plan-model', value: 'x' }), false);
  assert.deepEqual(seen, ['5']);
});
