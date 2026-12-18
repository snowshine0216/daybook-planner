import test from 'node:test';
import assert from 'node:assert/strict';
import { createActions } from '../../js/app/actions.js';

const harness = ({ items, failPut = false, readOnly = false }) => {
  let state = { items, notes: [], goals: [], reviews: [], recurrences: [], completionPrompt: null, readOnly };
  let shouldFail = failPut;
  const store = {
    put: async (name, doc) => {
      if (shouldFail) throw new Error('network down');
      state = { ...state, [name]: state[name].map((d) => (d.id === doc.id ? doc : d)) };
    },
    putIf: async () => true,
    remove: async () => {},
  };
  const actions = createActions({
    getState: () => state, setState: (p) => { state = { ...state, ...(typeof p === 'function' ? p(state) : p) }; },
    getStore: () => store, toast: () => {}, makeId: (p) => `${p}-1`, now: () => '2026-12-18T10:00:00.000Z',
  });
  return { actions, getState: () => state, setFail: (v) => { shouldFail = v; } };
};

test('R2: manual toggle opens completion sheet after confirmed write and handles rapid checks', async () => {
  const h = harness({
    items: [
      { id: 't1', title: 'Task A', date: '2026-12-18', slot: 9, hours: 1, status: 'open', doneAt: null },
      { id: 't2', title: 'Task B', date: '2026-12-18', slot: 10, hours: 1, status: 'open', doneAt: null },
    ],
  });
  assert.equal(await h.actions.toggle('t1'), true);
  assert.equal(h.getState().completionPrompt?.id, 't1');
  assert.equal(await h.actions.toggle('t2'), true);
  assert.equal(h.getState().completionPrompt?.id, 't2');
});

test('R2: failed completion write preserves draft and retries cleanly', async () => {
  const h = harness({ items: [{ id: 't2', title: 'Task B', date: '2026-12-18', status: 'done', doneAt: '2026-12-18T10:00:00Z' }] });
  h.setFail(true);
  assert.equal(await h.actions.saveCompletion('t2', { accomplished: '完成初稿', unfinished: '待复核' }), false);
  assert.equal(h.getState().completionPrompt?.draft?.accomplished, '完成初稿');
  assert.ok(h.getState().completionPrompt?.error);
  h.setFail(false);
  assert.equal(await h.actions.saveCompletion('t2', { accomplished: '完成初稿', unfinished: '待复核' }), true);
  assert.equal(h.getState().completionPrompt, null);
  assert.equal(h.getState().items[0].completion.accomplished, '完成初稿');
});

test('R2: failed status write or readOnly never opens completion sheet; skip and clear work cleanly', async () => {
  const ro = harness({ items: [{ id: 't1', title: 'Read only', date: '2026-12-18', status: 'open' }], readOnly: true });
  assert.equal(await ro.actions.toggle('t1'), false);
  assert.equal(ro.getState().completionPrompt, null);

  const fail = harness({ items: [{ id: 't1', title: 'Offline', date: '2026-12-18', status: 'open' }], failPut: true });
  assert.equal(await fail.actions.toggle('t1'), false);
  assert.equal(fail.getState().completionPrompt, null);

  const ok = harness({ items: [{ id: 't1', title: 'Clear me', date: '2026-12-18', status: 'done', completion: { accomplished: 'Done', unfinished: '' } }] });
  assert.equal(await ok.actions.clearCompletion('t1'), true);
  assert.equal(ok.getState().items[0].completion, null);
});
