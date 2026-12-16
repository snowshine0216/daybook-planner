import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settingsPatch, changeSetting } from '../../js/lib/settings.js';
import { createSettingsActions } from '../../js/app/settings-actions.js';

test('only explicit boolean consent and supported model ids override defaults', () => {
  const bad = settingsPatch([{ id: 'privacy', notesOptIn: 'yes' }, { id: 'models', coach: 'unknown' }]);
  assert.equal(bad.notesOptIn, false);
  assert.equal(bad.coachModel, 'deepseek-flash');
  const good = settingsPatch([{ id: 'privacy', notesOptIn: true }, { id: 'models', brief: 'qwen-nothink' }]);
  assert.equal(good.notesOptIn, true);
  assert.equal(good.briefModel, 'qwen-nothink');
  assert.equal(changeSetting([], 'notesOptIn', 'true'), null);
  assert.equal(changeSetting([], 'unknown', true), null);
  assert.equal(changeSetting([], 'coach', 'bad'), null);
});

test('conditional save keeps sibling switches and uses the revision read', async () => {
  const prior = { id: 'proactive', morning: false, rev: 'old' };
  const calls = [];
  const actions = createSettingsActions({ getState: () => ({ store: { kind: 'server' }, loaded: ['settings'], settings: [prior] }),
    putIf: async (...args) => { calls.push(args); return true; }, makeId: () => 'new', setState() {}, toast() {} });
  await actions.change('weekly', false);
  assert.deepEqual(calls, [['settings', { ...prior, weekly: false, rev: 'new' }, 'old']]);
});

test('wipe requires the exact matching token and a server store', async () => {
  const calls = [];
  const state = { store: { kind: 'server' }, loaded: ['settings'] };
  const actions = createSettingsActions({ getState: () => state, setState() {}, toast() {}, reload() {},
    api: { wipe: async (...args) => calls.push(args), status: async () => ({}) } });
  for (const token of ['', 'DELETE ', 'delete', 'DELETE TRACES']) await actions.wipe('data', token);
  await actions.wipe('traces', 'DELETE');
  await actions.wipe('data', 'DELETE');
  await actions.wipe('traces', 'DELETE TRACES');
  state.store.kind = 'local';
  await actions.wipe('data', 'DELETE');
  assert.deepEqual(calls, [['data', 'DELETE'], ['traces', 'DELETE TRACES']]);
});
