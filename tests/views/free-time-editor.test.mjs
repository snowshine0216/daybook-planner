import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeTimeEditor } from '../../js/views/free-time-editor.js';
import { createSettingsActions } from '../../js/app/settings-actions.js';

const RANGE = {
  id: 'range-1',
  label: 'Winter Sprint',
  from: '2026-12-14',
  to: '2026-12-31',
  byDay: { 0: [['10:00', '12:00']], 1: [['07:00', '19:00']], 2: [['07:00', '19:00']], 3: [['07:00', '19:00']], 4: [['07:00', '19:00']], 5: [['07:00', '19:00']], 6: [['10:00', '12:00']] },
};
const AVAIL = [{ id: 'availability', byDay: { 0: [['09:00', '12:00']], 1: [['07:00', '08:00']], 2: [['07:00', '08:00']], 3: [['07:00', '08:00']], 4: [['07:00', '08:00']], 5: [['07:00', '08:00']], 6: [['09:00', '12:00']] }, ranges: [RANGE], overrides: {} }];

test('saved date ranges are clickable to view/edit and show an Edit button alongside Remove (C7)', () => {
  const html = freeTimeEditor({ availability: AVAIL, planCap: 8, today: '2026-12-17' });
  assert.match(html, /data-action="ft-range-edit"[^>]*data-id="range-1"/);
  assert.match(html, /Winter Sprint/);
  assert.match(html, /07:00–19:00/);
  assert.match(html, /10:00–12:00/);
});

test('selecting a saved range loads its dates, label, 7-day windows, hidden rangeId and Cancel button', () => {
  const html = freeTimeEditor({ availability: AVAIL, planCap: 8, today: '2026-12-17', editingFreeRange: 'range-1' });
  assert.match(html, /name="rangeId"[^>]*value="range-1"/);
  assert.match(html, /value="range" selected/);
  assert.match(html, /name="from"[^>]*value="2026-12-14"/);
  assert.match(html, /name="to"[^>]*value="2026-12-31"/);
  assert.match(html, /name="label"[^>]*value="Winter Sprint"/);
  assert.match(html, /name="day\.1"[^>]*value="07:00–19:00"/);
  assert.match(html, /name="day\.6"[^>]*value="10:00–12:00"/);
  assert.match(html, /data-action="ft-range-cancel"/);
  assert.doesNotMatch(html, /name="from"[^>]*hidden/);
});

const makeHarness = () => {
  const puts = [];
  let state = { today: '2026-12-17', availability: AVAIL, settings: [], planCap: 8, editingFreeRange: 'range-1' };
  const actions = createSettingsActions({
    getState: () => state,
    setState: (p) => { state = { ...state, ...(typeof p === 'function' ? p(state) : p) }; },
    put: async (c, d) => { puts.push([c, d]); return true; },
    putIf: async () => true,
    makeId: () => 'range-new',
    now: () => '2026-12-17T01:00:00Z',
    toast() {},
  });
  return { actions, puts, getState: () => state };
};

test('saveFreeTime updates an existing range in place when rangeId is passed and clears editingFreeRange', async () => {
  const { actions, puts, getState } = makeHarness();
  const ok = await actions.saveFreeTime({
    scope: 'range', rangeId: 'range-1', from: '2026-12-14', to: '2026-12-31', label: 'Winter Sprint', cap: '8',
    byDayText: { 0: '10:00-14:00', 1: '08:00-18:00', 2: '08:00-18:00', 3: '08:00-18:00', 4: '08:00-18:00', 5: '08:00-18:00', 6: '10:00-14:00' },
  });
  assert.equal(ok, true);
  assert.equal(getState().editingFreeRange, null);
  const saved = puts.find(([c, d]) => c === 'availability' && d.id === 'availability')[1];
  assert.equal(saved.ranges.length, 1);
  assert.equal(saved.ranges[0].id, 'range-1');
  assert.deepEqual(saved.ranges[0].byDay[1], [['08:00', '18:00']]);
});

test('showSummary renders active schedule bar with Edit active button and deduplicates default date-span labels', () => {
  const auto = [{ ...AVAIL[0], ranges: [{ ...RANGE, label: '2026-12-14–2026-12-31' }] }];
  const html = freeTimeEditor({ availability: auto, planCap: 8, today: '2026-12-17', showSummary: true });
  assert.match(html, /Active schedule:/);
  assert.match(html, /Edit active/);
  assert.doesNotMatch(html, /2026-12-14 – 2026-12-31/);
});

test('deleteFreeRange clears editingFreeRange when deleting the currently edited range', async () => {
  const { actions, getState } = makeHarness();
  await actions.deleteFreeRange('range-1');
  assert.equal(getState().editingFreeRange, null);
});
