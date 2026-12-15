// T5 grade fixes in the arrange actions: double accept (B2), re-check on accept (S1), overdue notice (S3), undo outcome (S4),
// cap clamped to 1-12 (N1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createArrangeActions } from '../../js/app/arrange-actions.js';

const P = (id, extra = {}) => ({ id, title: id, status: 'active', kind: 'book', effortHours: 2, deadline: '2026-12-22', minSession: 1, maxSession: 2, prerequisites: [], resources: [], ...extra });
const GOOD = { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2 }], unscheduled: [] };

const harness = (pursuits = [P('p1')]) => {
  const box = { state: { today: '2026-12-16', nowHour: 10, pursuits, items: [], arrangement: null, availability: [{ id: 'daily-cap', hours: 3 }] }, puts: [], removes: [], toasts: [], outcomes: [], spans: [], calls: [] };
  const n = { id: 0, t: Date.parse('2026-12-16T02:00:00.000Z') };
  const deps = {
    getState: () => box.state,
    setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (c, d) => { await new Promise((r) => setTimeout(r, 5)); box.puts.push([c, d]); return true; },
    remove: async (c, id) => { box.removes.push([c, id]); return true; },
    toast: (m, undo) => box.toasts.push({ m, undo }), makeId: (p) => `${p}-${(n.id += 1)}`,
    now: () => new Date((n.t += 1000)).toISOString(), clock: () => 0,
    llm: { call: async (job, body) => { box.calls.push(body); return { ok: true, status: 'ok', json: GOOD, id: 'tr_1', ms: 5 }; },
      outcome: async (id, o) => box.outcomes.push([id, o]), span: async (s) => box.spans.push(s) },
  };
  return { box, a: createArrangeActions(deps) };
};

test('a second accept while the first is writing does nothing: one plan, one outcome (B2)', async () => {
  const { box, a } = harness();
  await a.arrange('m', 3);
  await Promise.all([a.acceptArrangement(), a.acceptArrangement()]);
  assert.equal(box.puts.length, 1);
  assert.equal(box.outcomes.filter(([, o]) => o.user?.action === 'accepted').length, 1);
});

test('accept re-checks against the week as it is now: a new task over a block stops the accept and shows it (S1)', async () => {
  const { box, a } = harness();
  await a.arrange('m', 3);
  box.state = { ...box.state, items: [{ id: 'call', title: 'Call with bank', date: '2026-12-16', slot: 19, hours: 1, status: 'open' }] };
  await a.acceptArrangement();
  assert.equal(box.puts.length, 0);
  assert.ok(box.state.arrangement.result.violations.some((v) => v.code === 'overlap'));
  assert.match(box.toasts.at(-1).m, /changed/);
});

test('overdue pursuits are named, not skipped silently (S3)', async () => {
  const { box, a } = harness([P('p1'), P('late', { title: 'Overdue book', deadline: '2026-12-12' })]);
  await a.arrange('m', 3);
  assert.deepEqual(box.state.arrangement.overdue.map((p) => p.title), ['Overdue book']);
  const only = harness([P('late', { title: 'Overdue book', deadline: '2026-12-12' })]);
  await only.a.arrange('m', 3);
  assert.match(only.box.toasts.at(-1).m, /Overdue book.*past its deadline/);
});

test('undo after accept is written to the trace (S4)', async () => {
  const { box, a } = harness();
  await a.arrange('m', 3);
  await a.acceptArrangement();
  await box.toasts.at(-1).undo();
  assert.deepEqual(box.outcomes.at(-1), ['tr_1', { user: { action: 'undone', after: 'accepted', blocks: 1 } }]);
  assert.ok(box.spans.some((s) => s.name === 'schedule.undo'));
});

test('the cap is clamped to 1-12 whatever the field says (N1)', async () => {
  const { box, a } = harness();
  await a.arrange('m', 13);
  assert.equal(JSON.parse(box.calls[0].messages[1].content).dailyCapHours, 12);
  assert.equal(box.state.planCap, 12);
});

// T6 grade fixes on regenerate and accept.
const pinned = (box, block) => {
  const a = box.state.arrangement;
  box.state = { ...box.state, arrangement: { ...a, result: { ...a.result, proposal: { ...a.result.proposal, blocks: [...a.result.proposal.blocks, { ...block, pinned: true }] } } } };
};

test('T6 S2: Regenerate with pins the scheduler cannot take keeps the proposal and names the block', async () => {
  const { box, a } = harness();
  await a.arrange('m', 3);
  const pin = { pursuitId: 'p1', date: '2026-12-20', slot: 9, hours: 1 };
  pinned(box, pin);
  pinned(box, pin);
  const before = box.state.arrangement;
  await a.arrange('m', 3);
  assert.equal(box.calls.length, 1, 'no model call');
  assert.equal(box.state.arrangement, before);
  assert.match(box.toasts.at(-1).m, /Two “p1” blocks sit at 12-20 09:00/);
});

test('T6 S4: accept never writes blocks of a pursuit that is gone; it drops them and says so', async () => {
  const { box, a } = harness([P('p1'), P('p2')]);
  await a.arrange('m', 3);
  pinned(box, { pursuitId: 'p2', date: '2026-12-20', slot: 9, hours: 1 });
  box.state = { ...box.state, pursuits: [P('p1')] };
  await a.acceptArrangement();
  assert.equal(box.puts.length, 0);
  assert.ok(box.state.arrangement.result.proposal.blocks.every((b) => b.pursuitId === 'p1'));
  assert.match(box.toasts.at(-1).m, /no longer in your pursuits/);
});

test('T6 N1 / T5 NN3: the accepted outcome counts pins kept through a regenerate and the hand edits', async () => {
  const { box, a } = harness();
  await a.arrange('m', 3);
  pinned(box, { pursuitId: 'p1', date: '2026-12-20', slot: 9, hours: 1 });
  await a.arrange('m', 3);
  await a.acceptArrangement();
  const user = box.outcomes.find(([, o]) => o.user?.action === 'accepted')[1].user;
  assert.deepEqual([user.edited, user.pins, user.edits], [true, 1, 0]);
});

test('T5 NN2: a fractional cap rounds down (a maximum)', async () => {
  const { box, a } = harness();
  await a.arrange('m', 2.5);
  assert.equal(box.state.planCap, 2);
});

test('T5 NN1: a check turned red at accept by a change to the week is marked weekChanged, not as the user\'s edit', async () => {
  const { box, a } = harness();
  await a.arrange('m', 3);
  box.state = { ...box.state, items: [{ id: 'call', title: 'Call with bank', date: '2026-12-16', slot: 19, hours: 1, status: 'open' }] };
  await a.acceptArrangement();
  assert.deepEqual(box.state.arrangement.weekChanged, ['busy']);
});
