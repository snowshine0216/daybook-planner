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

const delayedHarness = () => {
  let releasePut = null;
  let state = {
    items: [
      { id: 't1', title: 'Alpha', date: '2026-12-18', status: 'done', doneAt: '2026-12-18T10:00:00Z' },
      { id: 't2', title: 'Bravo', date: '2026-12-18', status: 'open', doneAt: null },
    ],
    notes: [], goals: [], reviews: [], recurrences: [], drafts: {}, completionPrompt: { id: 't1', draft: null, error: null, busy: false }, readOnly: false,
  };
  const store = {
    put: (name, doc) => new Promise((resolve) => {
      const done = () => { state = { ...state, [name]: state[name].map((d) => (d.id === doc.id ? doc : d)) }; resolve(); };
      if (doc.id === 't1' && doc.completion) releasePut = done; else done();
    }),
    putIf: async () => true, remove: async () => {},
  };
  const setState = (p) => { state = { ...state, ...(typeof p === 'function' ? p(state) : p) }; };
  const actions = createActions({ getState: () => state, setState, getStore: () => store, toast: () => {}, makeId: (p) => `${p}-1`, now: () => '2026-12-18T10:05:00.000Z' });
  return { actions, getState: () => state, release: () => releasePut?.() };
};

test('F1: switching tasks isolates completion drafts, keeps Alpha recoverable, and guards delayed save/toggle', async () => {
  const h = delayedHarness();
  h.actions.draftCompletion('t1', { accomplished: 'Only for Alpha', unfinished: '' });
  const savingAlpha = h.actions.saveCompletion('t1', { accomplished: 'Only for Alpha', unfinished: '' });
  await h.actions.toggle('t2');
  assert.equal(h.getState().completionPrompt?.id, 't2');
  assert.equal(h.getState().completionPrompt?.draft, null);
  h.release();
  assert.equal(await savingAlpha, true);
  assert.equal(h.getState().completionPrompt?.id, 't2');
  assert.equal(h.getState().items.find((i) => i.id === 't1').completion.accomplished, 'Only for Alpha');
  assert.equal(h.getState().items.find((i) => i.id === 't2').completion ?? null, null);
});
