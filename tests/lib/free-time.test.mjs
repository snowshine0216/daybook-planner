// Free time (pure): per-day weekly template, per-date overrides, the user's edits for this week, and the saved record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toggleFreeHour, templateByDay, freeHoursOn, availabilityOf, editFree, freeOverrides, keepForWeek, saveAsTemplate } from '../../js/lib/free-time.js';
import * as F from './schedule.fixtures.mjs';

test('free time: a weekday/weekend template becomes per-day; toggling an hour adds or removes it, merging windows', () => {
  const byDay = templateByDay(F.EVENINGS);
  assert.deepEqual(byDay[3], [[7, 8], [19, 22]]);
  assert.deepEqual(byDay[0], [[9, 12], [14, 18]]);
  const wedOn = toggleFreeHour(byDay[3], 8);
  assert.deepEqual(wedOn, [[7, 9], [19, 22]]);
  assert.deepEqual(toggleFreeHour(wedOn, 20), [[7, 9], [19, 20], [21, 22]]);
  assert.deepEqual(toggleFreeHour([[7, 8]], 7), []);
});

test('freeHoursOn reads overrides first, then the per-day template', () => {
  const input = { availability: { byDay: templateByDay(F.EVENINGS) }, overrides: { '2026-12-19': [[10, 12]] } };
  assert.deepEqual(freeHoursOn(input, '2026-12-19'), [10, 11]);
  assert.deepEqual(freeHoursOn(input, '2026-12-16'), [7, 19, 20, 21]);
});

const FALLBACK = { weekday: [[7, 8], [19, 22]], weekend: [[9, 12], [14, 18]] };

test('availabilityOf: the saved record, else the fallback template; edits start empty', () => {
  const none = availabilityOf([], FALLBACK);
  assert.deepEqual(none.byDay[3], [[7, 8], [19, 22]]);
  assert.deepEqual([none.overrides, none.edits], [{}, {}]);
  const saved = availabilityOf([{ id: 'availability', byDay: { ...none.byDay, 3: [[6, 7]] }, overrides: { '2026-12-19': [] } }], FALLBACK);
  assert.deepEqual(saved.byDay[3], [[6, 7]]);
  assert.deepEqual(saved.overrides, { '2026-12-19': [] });
});

test('editFree toggles an hour on top of the override or template for that date; freeOverrides merges edits last', () => {
  const free = { ...availabilityOf([], FALLBACK), overrides: { '2026-12-19': [[10, 12]] } };
  const e1 = editFree(free, '2026-12-16', 8);
  assert.deepEqual(e1.edits, { '2026-12-16': [[7, 9], [19, 22]] });
  const e2 = editFree(e1, '2026-12-19', 10);
  assert.deepEqual(freeOverrides(e2), { '2026-12-16': [[7, 9], [19, 22]], '2026-12-19': [[11, 12]] });
  assert.deepEqual(free.overrides, { '2026-12-19': [[10, 12]] });
});

test('keepForWeek stores the edits as date overrides; saveAsTemplate writes them per weekday and clears those dates', () => {
  const free = editFree({ ...availabilityOf([], FALLBACK), overrides: { '2026-12-16': [[6, 7]], '2026-12-30': [] } }, '2026-12-16', 6);
  const week = keepForWeek(free);
  assert.deepEqual(week.overrides, { '2026-12-16': [], '2026-12-30': [] });
  assert.equal(week.id, 'availability');
  const tpl = saveAsTemplate(free);
  assert.deepEqual(tpl.byDay[3], []);
  assert.deepEqual(tpl.byDay[4], [[7, 8], [19, 22]]);
  assert.deepEqual(tpl.overrides, { '2026-12-30': [] });
});
