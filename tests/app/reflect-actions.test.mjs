import test from 'node:test';
import assert from 'node:assert/strict';
import { periodRange } from '../../js/lib/dates.js';
import { createReflectActions } from '../../js/app/reflect-actions.js';

const stampOf = (doc) => (doc ? String(doc.rev ?? doc.updatedAt ?? '') : 'none');

const makeHarness = () => {
  let state = { reviews: [], settings: [], reflectStatus: {} };
  let serverReviews = [];
  const putIf = async (name, doc, expected) => {
    const cur = serverReviews.find((r) => r.id === doc.id) ?? null;
    if (stampOf(cur) !== expected) { state = { ...state, reviews: [...serverReviews] }; return false; }
    serverReviews = [...serverReviews.filter((r) => r.id !== doc.id), doc];
    state = { ...state, reviews: [...serverReviews] };
    return true;
  };
  const put = async (name, doc) => { state = { ...state, [name]: [...state[name].filter((d) => d.id !== doc.id), doc] }; return true; };
  const api = createReflectActions({
    getState: () => state, setState: (p) => { state = { ...state, ...(typeof p === 'function' ? p(state) : p) }; },
    put, putIf, toast: () => {}, now: () => '2026-12-18T12:00:00.000Z',
  });
  return { api, getState: () => state, getServer: () => serverReviews, mutateServer: (fn) => { serverReviews = fn(serverReviews); } };
};

test('R5: stale second tab gets visible conflict, preserves draft, and retry merges without clobbering sibling section', async () => {
  const h = makeHarness();
  const range = periodRange('day', '2026-12-18');
  assert.equal(await h.api.saveQuick(range, { wins: 'Win A', blockers: '', focus: '' }), true);
  // Another tab writes Grid on the server while this tab still holds rev=1
  h.mutateServer((list) => list.map((r) => ({ ...r, rev: 2, grid: { cells: [{ id: 'c1', title: '每日小记', prompt: '', text: 'Tab2 晴朗' }] } })));
  assert.equal(await h.api.saveDeep(range, { event: 'Tab1 事件', nextAction: 'Tab1 动作' }, { remindTomorrow: true }), false);
  assert.equal(h.getState().reflectStatus[range.id]?.conflict, true);
  assert.equal(h.getServer()[0].grid.cells[0].text, 'Tab2 晴朗');
  // Retry merges Tab1 deep onto latest server rev=2 -> rev=3 keeps BOTH Tab2 grid and Tab1 deep!
  assert.equal(await h.api.retryConflict(range), true);
  const finalDoc = h.getServer()[0];
  assert.equal(finalDoc.rev, 3);
  assert.equal(finalDoc.wins, 'Win A');
  assert.equal(finalDoc.grid.cells[0].text, 'Tab2 晴朗');
  assert.equal(finalDoc.deep.event, 'Tab1 事件');
  assert.equal(finalDoc.experiment.dueDate, '2026-12-19');
});

test('R8: saveGridCell and saveGridDefault persist labels and preserve existing sections', async () => {
  const h = makeHarness();
  const range = periodRange('day', '2026-12-18');
  assert.equal(await h.api.saveGridCell(range, 'c1', { title: '积极主动', prompt: '我控制了什么？', text: '先沟通目标', custom: true }), true);
  assert.equal(await h.api.saveGridDefault(range), true);
  assert.equal(h.getState().settings[0].id, 'reflect-grid-template');
  assert.equal(h.getState().settings[0].cells[0].title, '积极主动');
});

test('F2: refreshed stale tab detects conflict against baseStamp and merges only dirty fields', async () => {
  const h = makeHarness();
  const range = periodRange('day', '2026-12-18');
  // Tab B saves assumption, nextAction and experiment -> rev 1
  assert.equal(await h.api.saveDeep(range, { assumption: 'B assumption', nextAction: 'B action' }, { remindTomorrow: true }), true);
  assert.equal(h.getServer()[0].rev, 1);
  // Tab A started editing event against baseStamp='none', refreshed to rev=1, then saves only its dirty event
  const ok = await h.api.saveDeep(range, { event: 'A event' }, { baseStamp: 'none', remindTouched: false });
  assert.equal(ok, false);
  assert.equal(h.getState().reflectStatus[range.id]?.conflict, true);
  assert.equal(h.getServer()[0].deep.assumption, 'B assumption');
  assert.equal(h.getServer()[0].experiment.text, 'B action');
  assert.equal(await h.api.retryConflict(range), true);
  const merged = h.getServer()[0];
  assert.equal(merged.rev, 2);
  assert.equal(merged.deep.event, 'A event');
  assert.equal(merged.deep.assumption, 'B assumption');
  assert.equal(merged.deep.nextAction, 'B action');
  assert.equal(merged.experiment.text, 'B action');
});

test('F2: refreshed same-field conflict rejects silent overwrite and discard clears conflict state', async () => {
  const h = makeHarness();
  const range = periodRange('day', '2026-12-18');
  assert.equal(await h.api.saveDeep(range, { event: 'B2' }, { remindTouched: false }), true);
  assert.equal(await h.api.saveDeep(range, { event: 'A2' }, { baseStamp: 'none', remindTouched: false }), false);
  assert.equal(h.getServer()[0].deep.event, 'B2');
  assert.equal(h.getState().reflectStatus[range.id]?.conflict, true);
  h.api.discardConflict(range);
  assert.equal(h.getState().reflectStatus[range.id]?.conflict, false);
});

test('F5: reminder cancellation removes owned cue while unrelated edits preserve the other template cue', async () => {
  const h = makeHarness();
  const range = periodRange('day', '2026-12-18');
  assert.equal(await h.api.saveDeep(range, { nextAction: 'First' }, { remindTomorrow: true }), true);
  assert.equal(h.getServer()[0].experiment?.text, 'First');
  // Deliberate cancel in Deep: uncheck remindTomorrow
  assert.equal(await h.api.saveDeep(range, { nextAction: 'Second' }, { remindTomorrow: false }), true);
  assert.equal(h.getServer()[0].experiment, null);
  // Save Grid experiment -> then save Deep with empty nextAction: Grid experiment must survive!
  assert.equal(await h.api.saveGridCell(range, 'c1', { title: '每日小记', prompt: '', text: '笔记', custom: false }, { remindTomorrow: true, nextAction: 'Grid cue' }), true);
  assert.equal(h.getServer()[0].experiment?.sourceMode, 'grid');
  assert.equal(await h.api.saveDeep(range, { event: 'Only event', nextAction: '' }, { remindTomorrow: true }), true);
  assert.equal(h.getServer()[0].experiment?.text, 'Grid cue');
  assert.equal(h.getServer()[0].experiment?.sourceMode, 'grid');
  // Deliberate replacement from Deep with non-empty nextAction updates shared experiment
  assert.equal(await h.api.saveDeep(range, { nextAction: 'Deep override' }, { remindTomorrow: true }), true);
  assert.equal(h.getServer()[0].experiment?.text, 'Deep override');
  assert.equal(h.getServer()[0].experiment?.sourceMode, 'deep');
});
