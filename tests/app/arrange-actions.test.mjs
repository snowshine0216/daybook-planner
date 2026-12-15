// Arrange actions with fake deps: the gateway client is a stub that answers like the server would.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createArrangeActions } from '../../js/app/arrange-actions.js';

const PURSUITS = [{ id: 'p1', title: 'DDIA', status: 'active', kind: 'book', effortHours: 2, deadline: '2026-12-22', minSession: 1, maxSession: 2, prerequisites: [], resources: [] }];
const GOOD = { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2 }], unscheduled: [] };

const harness = (reply = { ok: true, status: 'ok', json: GOOD, id: 'tr_1', ms: 800 }) => {
  const box = { state: { today: '2026-12-16', nowHour: 10, pursuits: PURSUITS, items: [], arrangement: null, availability: [{ id: 'daily-cap', hours: 3 }] }, puts: [], removes: [], toasts: [], calls: [], outcomes: [], spans: [] };
  const t = { v: Date.parse('2026-12-16T02:00:00.000Z'), c: 0, id: 0 };
  const deps = {
    getState: () => box.state,
    setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (n, d) => box.puts.push([n, d]), remove: async (n, id) => box.removes.push([n, id]),
    toast: (m, undo) => box.toasts.push({ m, undo }), makeId: (p) => `${p}-${(t.id += 1)}`,
    now: () => new Date((t.v += 1000)).toISOString(), clock: () => (t.c += 3),
    llm: { call: async (job, body) => { box.calls.push([job, body]); return reply; }, outcome: async (id, o) => box.outcomes.push([id, o]), span: async (s) => box.spans.push(s) },
  };
  return { box, a: createArrangeActions(deps), deps };
};

test('arrange runs the flow with the cap and model, writes validate spans and outcomes under one traceId', async () => {
  const { box, a } = harness();
  await a.arrange('qwen3.8-flash', 2);
  const [job, body] = box.calls[0];
  assert.deepEqual([job, body.model, JSON.parse(body.messages[1].content).dailyCapHours], ['schedule.propose', 'qwen3.8-flash', 2]);
  assert.equal(box.state.arrangement.status, 'ready');
  assert.equal(box.state.arrangement.result.source, 'llm');
  assert.deepEqual(box.spans.map((s) => [s.name, s.traceId]), [['schedule.validate', body.traceId]]);
  assert.deepEqual(box.outcomes, [['tr_1', { validator: { ok: true, codes: [] } }]]);
});

test('accept writes linked items, reports the outcome and an apply span; the toast undo removes them', async () => {
  const { box, a } = harness();
  await a.arrange('deepseek-flash', 3);
  await a.acceptArrangement();
  assert.equal(box.puts.length, 1);
  const [, item] = box.puts[0];
  assert.deepEqual([item.pursuitId, item.date, item.slot, item.hours, item.title], ['p1', '2026-12-16', 19, 2, 'DDIA']);
  assert.match(item.planId, /^plan-/);
  assert.deepEqual(box.outcomes.at(-1), ['tr_1', { user: { action: 'accepted', source: 'llm', blocks: 1, planId: item.planId, edited: false, pins: 0, edits: 0, warnings: 0 } }]);
  assert.equal(box.spans.at(-1).name, 'schedule.apply');
  assert.equal(box.state.arrangement, null);
  box.toasts.at(-1).undo();
  assert.deepEqual(box.removes, [['items', item.id]]);
});

test('nothing to plan → a toast and no call', async () => {
  const { box, a } = harness();
  box.state = { ...box.state, pursuits: [] };
  await a.arrange('deepseek-flash', 3);
  assert.deepEqual(box.calls, []);
  assert.match(box.toasts[0].m, /No pursuit needs time/);
});

test('discard reports the outcome and clears the proposal', async () => {
  const { box, a } = harness();
  await a.arrange('deepseek-flash', 3);
  a.discardArrangement();
  assert.deepEqual(box.outcomes.at(-1)[1].user.action, 'discarded');
  assert.equal(box.state.arrangement, null);
  assert.deepEqual(box.puts, []);
});

test('a failed write keeps the proposal and does not claim success (T4 grade S7, same rule)', async () => {
  const { box, deps } = harness();
  const a = createArrangeActions({ ...deps, put: async () => false });
  await a.arrange('deepseek-flash', 3);
  await a.acceptArrangement();
  assert.equal(box.state.arrangement.status, 'ready');
  assert.ok(!box.toasts.some((t) => /Added/.test(t.m)));
});

test('regenerate sends the hand-pinned blocks, keeps them pinned, and reports "regenerated" on the old call', async () => {
  const { box, a } = harness();
  await a.arrange('deepseek-flash', 3);
  const pinned = { pursuitId: 'p1', date: '2026-12-17', slot: 7, hours: 1, pinned: true };
  box.state = { ...box.state, arrangement: { ...box.state.arrangement, result: { ...box.state.arrangement.result, proposal: { blocks: [pinned], unscheduled: [] } } } };
  await a.arrange('deepseek-flash', 3);
  const sent = JSON.parse(box.calls.at(-1)[1].messages[1].content);
  assert.deepEqual(sent.pins, [{ pursuitId: 'p1', date: '2026-12-17', slot: 7, hours: 1 }]);
  assert.ok(box.outcomes.some(([id, o]) => id === 'tr_1' && o.user?.action === 'regenerated'));
  assert.ok(box.spans.some((s) => s.name === 'schedule.regenerate'));
});

test('arrange reads the saved free time (per-day template + overrides)', async () => {
  const { box, a } = harness();
  const byDay = { 0: [], 1: [], 2: [], 3: [[19, 22]], 4: [[6, 7]], 5: [], 6: [] };
  box.state = { ...box.state, availability: [{ id: 'availability', byDay, overrides: { '2026-12-18': [[8, 9]] } }] };
  await a.arrange('deepseek-flash', 3);
  const sent = JSON.parse(box.calls[0][1].messages[1].content);
  assert.deepEqual(sent.availability, { byDay });
  assert.deepEqual(sent.overrides['2026-12-18'], [[8, 9]]);
  assert.equal(box.state.arrangement.mode, 'move');
});

test('T7 grade S4: a new "Max hours a day" is saved once, so Goals and a reload use the same cap', async () => {
  const { box, a } = harness();
  await a.arrange('deepseek-flash', 6);
  assert.deepEqual(box.puts.filter(([c]) => c === 'availability'), [['availability', { id: 'daily-cap', hours: 6 }]]);
  box.puts.length = 0;
  box.state = { ...box.state, arrangement: null, availability: [{ id: 'daily-cap', hours: 6 }] };
  await a.arrange('deepseek-flash', 6);
  assert.deepEqual(box.puts.filter(([c]) => c === 'availability'), []);
  box.state = { ...box.state, arrangement: null, availability: [] };
  await a.arrange('deepseek-flash', 3);
  assert.deepEqual(box.puts.filter(([c]) => c === 'availability'), [], 'the default 3h needs no record');
});

test('T7 re-grade NEW-3: changing "Max hours a day" saves it at once (no arrange needed); the same value saves nothing', async () => {
  const { box, a } = harness();
  await a.setCap('6');
  assert.equal(box.state.planCap, 6);
  assert.deepEqual(box.puts, [['availability', { id: 'daily-cap', hours: 6 }]]);
  box.puts.length = 0;
  box.state = { ...box.state, availability: [{ id: 'daily-cap', hours: 6 }] };
  await a.setCap('6');
  await a.setCap('99');
  assert.deepEqual(box.puts, [['availability', { id: 'daily-cap', hours: 12 }]]);
});
