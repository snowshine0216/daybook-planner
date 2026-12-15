// Plan actions with fake deps: state container, store, LLM client, clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlanActions } from '../../js/app/plan-actions.js';
import { TODAY, TEXT, GOOD } from '../lib/intake.fixtures.mjs';

const harness = (reply = { ok: true, json: GOOD, id: 'tr_1', traceId: 'pl_1', ms: 1200 }) => {
  const box = { state: { today: TODAY, pursuits: [], intake: null }, puts: [], removes: [], toasts: [], calls: [], outcomes: [], spans: [] };
  const clock = { t: Date.parse('2026-12-16T02:00:00.000Z') };
  const deps = {
    getState: () => box.state,
    setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (name, doc) => box.puts.push([name, doc]), remove: async (name, id) => box.removes.push([name, id]),
    toast: (m, undo) => box.toasts.push([m, Boolean(undo)]), makeId: (p) => `${p}-${box.puts.length}-${Math.round(clock.t % 1000)}`,
    now: () => { clock.t += 1000; return new Date(clock.t).toISOString(); },
    llm: { call: async (job, body) => { box.calls.push([job, body]); return reply; }, outcome: async (...a) => box.outcomes.push(a), span: async (s) => box.spans.push(s) },
  };
  DEPS.set(box, deps);
  return { box, plan: createPlanActions(deps) };
};
const DEPS = new WeakMap();
const depsOf = (box) => DEPS.get(box);

test('understand sends the intake job through the gateway client and shows drafts', async () => {
  const { box, plan } = harness();
  await plan.understand(TEXT, 'qwen3.8-flash');
  const [job, body] = box.calls[0];
  assert.deepEqual([job, body.model, body.json, body.promptVersion], ['intake.parse', 'qwen3.8-flash', true, 'intake@1']);
  assert.equal(box.state.intake.status, 'ready');
  assert.equal(box.state.intake.drafts.length, 3);
  assert.equal(box.state.intakeModel, 'qwen3.8-flash');
});

test('a failed call shows the error and writes nothing', async () => {
  const { box, plan } = harness({ ok: false, status: 'timeout', error: 'timed out', traceId: 'pl_2' });
  await plan.understand(TEXT, 'deepseek-flash');
  assert.deepEqual([box.state.intake.status, box.state.intake.error], ['error', 'timed out']);
  assert.deepEqual(box.puts, []);
});

test('saving drafts writes pursuits with real ids, maps prerequisites, and reports the review on the trace', async () => {
  const { box, plan } = harness();
  await plan.understand(TEXT, 'deepseek-flash');
  const rows = box.state.intake.drafts.map((d, i) => (i === 0 ? { ...d, effortHours: 8 } : d));
  await plan.saveDrafts(rows);
  assert.equal(box.puts.length, 3);
  const [ddia, , bt] = box.puts.map(([, d]) => d);
  assert.deepEqual(bt.prerequisites, [box.puts[1][1].id]);
  assert.equal(ddia.effortHours, 8);
  assert.deepEqual(box.outcomes[0], ['tr_1', { user: { action: 'saved', proposed: 3, saved: 3, dropped: 0, added: 0, edited: 1, fields: { effortHours: 1 } } }]);
  assert.deepEqual([box.spans[0].traceId, box.spans[0].name, box.spans[0].kind], ['pl_1', 'intake.review', 'user']);
  assert.equal(box.state.intake, null);
});

test('a row without a deadline blocks saving with a toast', async () => {
  const { box, plan } = harness();
  plan.addDraft();
  await plan.saveDrafts(box.state.intake.drafts.map((d) => ({ ...d, title: 'Read' })));
  assert.deepEqual(box.puts, []);
  assert.match(box.toasts[0][0], /Row 1: deadline is missing/);
});

test('delete offers undo; edit refuses an empty title', async () => {
  const { box, plan } = harness();
  box.state = { ...box.state, pursuits: [{ id: 'p1', title: 'DDIA', kind: 'book', effortHours: 6, deadline: '2026-12-25', minSession: 1, maxSession: 2, resources: [], prerequisites: [] }] };
  plan.savePursuit('p1', { title: ' ' });
  assert.deepEqual(box.puts, []);
  plan.deletePursuit('p1');
  assert.deepEqual(box.removes, [['pursuits', 'p1']]);
  assert.deepEqual(box.toasts.at(-1), ['Deleted “DDIA”.', true]);
});

test('Understand again with drafts open records "regenerated" on the first call (T4 grade S1)', async () => {
  const { box, plan } = harness();
  await plan.understand(TEXT, 'deepseek-flash');
  await plan.understand(TEXT, 'qwen3.8-flash');
  assert.deepEqual(box.outcomes[0], ['tr_1', { user: { action: 'regenerated', proposed: 3 } }]);
  assert.equal(box.state.intake.status, 'ready');
});

test('past deadlines are refused for drafts, and for an edit that changes the deadline (T4 grade S3)', async () => {
  const { box, plan } = harness();
  await plan.understand(TEXT, 'deepseek-flash');
  await plan.saveDrafts(box.state.intake.drafts.map((d, i) => (i === 0 ? { ...d, deadline: '2020-01-01' } : d)));
  assert.deepEqual(box.puts, []);
  assert.match(box.toasts.at(-1)[0], /Row 1: deadline is in the past/);
  box.state = { ...box.state, pursuits: [{ id: 'old', title: 'Overdue', kind: 'book', effortHours: 6, deadline: '2026-12-01', minSession: 1, maxSession: 2, resources: [], prerequisites: [] }] };
  plan.savePursuit('old', { deadline: '2026-12-02' });
  assert.deepEqual(box.puts, []);
  plan.savePursuit('old', { title: 'Overdue, renamed', deadline: '2026-12-01' });
  assert.equal(box.puts.at(-1)[1].title, 'Overdue, renamed');
});

test('a failed write keeps the drafts and does not claim success (T4 grade S7)', async () => {
  const { box, plan } = harness();
  await plan.understand(TEXT, 'deepseek-flash');
  const failing = createPlanActions({ ...depsOf(box), put: async () => false });
  await failing.saveDrafts(box.state.intake.drafts);
  assert.equal(box.state.intake.status, 'ready');
  assert.ok(!box.toasts.some(([m]) => /Saved/.test(m)));
});

test('add / drop row keep what the user typed, so labels like "after X" use the typed title (T4 re-grade N3)', async () => {
  const { box, plan } = harness();
  await plan.understand(TEXT, 'deepseek-flash');
  const typed = box.state.intake.drafts.map((d, i) => (i === 0 ? { ...d, title: 'Typed title' } : d));
  plan.addDraft(typed);
  assert.equal(box.state.intake.drafts[0].title, 'Typed title');
  assert.equal(box.state.intake.drafts.length, 4);
  plan.dropDraft(box.state.intake.drafts[3].draftId, box.state.intake.drafts.map((d, i) => (i === 1 ? { ...d, effortHours: 9 } : d)));
  assert.deepEqual([box.state.intake.drafts.length, box.state.intake.drafts[1].effortHours], [3, 9]);
});

test('a failed edit write keeps the edit form open (N-c)', async () => {
  const { box } = harness();
  box.state = { ...box.state, pursuits: [{ id: 'p1', kind: 'book', title: 'A', effortHours: 4, deadline: '2026-12-30', minSession: 1, maxSession: 2, resources: [], prerequisites: [], status: 'active' }], editingPursuit: 'p1' };
  const failing = createPlanActions({ ...depsOf(box), put: async () => false });
  await failing.savePursuit('p1', { effortHours: 9 });
  assert.equal(box.state.editingPursuit, 'p1');
});

test('a retry after a partly failed save reuses the same ids, so no row is stored twice (N-d)', async () => {
  const { box, plan } = harness();
  await plan.understand(TEXT, 'deepseek-flash');
  const seen = [];
  const n = { v: 0 };
  const ids = { makeId: (p) => `${p}-${(n.v += 1)}` };
  const flaky = createPlanActions({ ...depsOf(box), ...ids, put: async (_, d) => { seen.push(d.id); return seen.length !== 2; } });
  await flaky.saveDrafts(box.state.intake.drafts);
  const first = [...seen];
  seen.length = 0;
  await createPlanActions({ ...depsOf(box), ...ids, put: async (_, d) => { seen.push(d.id); return true; } }).saveDrafts(box.state.intake.drafts);
  assert.deepEqual(seen, first);
  assert.equal(new Set(first).size, 3);
});

test('deleting a pursuit tells the open proposal to drop its blocks (T6 grade S4)', () => {
  const { box, plan } = harness();
  const forgot = [];
  DEPS.get(box).forgetPursuit = (id) => { forgot.push(id); return 3; };
  box.state = { ...box.state, pursuits: [{ id: 'p1', title: 'DDIA', kind: 'book', effortHours: 6, deadline: '2026-12-25', minSession: 1, maxSession: 2, resources: [], prerequisites: [] }] };
  plan.deletePursuit('p1');
  assert.deepEqual(forgot, ['p1']);
  assert.match(box.toasts.at(-1)[0], /Deleted “DDIA”\. Its 3 blocks left the proposed week\./);
});
