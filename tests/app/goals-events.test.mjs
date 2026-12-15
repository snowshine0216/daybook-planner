// Goals tab events (T7): buttons and tree inputs reach the roadmap actions with the right arguments.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalsHandlers, goalsChange } from '../../js/app/goals-events.js';

const spy = () => {
  const calls = [];
  const fn = (name) => (...args) => calls.push([name, ...args]);
  return { calls, roadmap: Object.fromEntries(['breakdown', 'addMilestone', 'remove', 'undo', 'accept', 'discard', 'edit', 'setTarget'].map((n) => [n, fn(n)])) };
};

test('tree inputs: a week target goes to setTarget as a number; other fields go to edit', () => {
  const { calls, roadmap } = spy();
  const change = goalsChange(roadmap);
  assert.equal(change({ dataset: { rm: 'target', key: 'p1', week: '2026-W52' }, value: '4' }), true);
  assert.equal(change({ dataset: { rm: 'milestones', key: 'm1', field: 'effortHours' }, value: '30' }), true);
  assert.equal(change({ dataset: {}, value: 'x' }), false);
  assert.deepEqual(calls, [['setTarget', 'p1', '2026-W52', 4], ['edit', 'milestones', 'm1', 'effortHours', '30']]);
});

test('buttons: zoom sets state; add month, remove, undo, accept, discard call the actions', () => {
  const { calls, roadmap } = spy();
  const patches = [];
  const h = goalsHandlers({ getState: () => ({}), setState: (p) => patches.push(p), roadmap });
  h['rm-zoom']({ zoom: 'week' });
  h['rm-add-ms']({ goal: 'g1' });
  h['rm-remove']({ kind: 'pursuits', key: 'p2' });
  ['rm-undo', 'rm-accept', 'rm-discard'].forEach((k) => h[k]({}));
  assert.deepEqual(patches, [{ rmZoom: 'week' }]);
  assert.deepEqual(calls, [['addMilestone', 'g1'], ['remove', 'pursuits', 'p2'], ['undo'], ['accept'], ['discard']]);
});
