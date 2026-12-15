// Traces screen actions (T9) with a fake API: load, filter, open (pipeline calls + spans), labels saved, promote.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTracesActions } from '../../js/app/traces-actions.js';

const LIST = [{ id: 'a', traceId: 'pl_1', job: 'schedule.propose', labels: [] }, { id: 'b', traceId: 'pl_1', job: 'schedule.repair', labels: ['x'] }, { id: 'c', traceId: 'pl_2', job: 'j', labels: [] }];
const harness = ({ ok = true } = {}) => {
  const box = { state: { traces: [], traceFilters: {}, traceOpen: null, tracesStatus: 'idle' }, toasts: [], saved: [] };
  const api = { list: async () => (ok ? LIST : null), spans: async (tid) => [{ spanId: 's', traceId: tid, name: 'schedule.validate' }],
    setLabels: async (id, labels) => { box.saved.push([id, labels]); return ok; }, promote: async (id) => (ok ? { ok: true, existed: false, file: `/x/${id}.json` } : null) };
  const deps = { getState: () => box.state, setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; }, toast: (m) => box.toasts.push(m), api };
  return { box, tr: createTracesActions(deps) };
};

test('load reads the traces; a failure says why', async () => {
  const { box, tr } = harness();
  await tr.load();
  assert.deepEqual([box.state.tracesStatus, box.state.traces.length], ['ready', 3]);
  const bad = harness({ ok: false });
  await bad.tr.load();
  assert.match(bad.box.toasts[0], /local server/);
});

test('open gathers the pipeline: every call with the same traceId, plus its spans', async () => {
  const { box, tr } = harness();
  await tr.load();
  await tr.open('b');
  assert.deepEqual([box.state.traceOpen.id, box.state.traceOpen.calls.map((c) => c.id), box.state.traceOpen.spans.length], ['b', ['a', 'b'], 1]);
  tr.filter('job', 'j');
  assert.deepEqual(box.state.traceFilters, { job: 'j' });
  tr.close();
  assert.equal(box.state.traceOpen, null);
});

test('labels: add (trimmed, no duplicates, saved to the server), remove; promote says where the case went', async () => {
  const { box, tr } = harness();
  await tr.load();
  await tr.addLabel('a', '  cap-violation ');
  await tr.addLabel('a', 'cap-violation');
  await tr.addLabel('a', ' ');
  assert.deepEqual(box.saved, [['a', ['cap-violation']]]);
  assert.deepEqual(box.state.traces[0].labels, ['cap-violation']);
  await tr.removeLabel('b', 'x');
  assert.deepEqual(box.state.traces[1].labels, []);
  await tr.promote('a');
  assert.match(box.toasts.at(-1), /eval case.*no gold.*\/x\/a\.json/);
});
