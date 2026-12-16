import { test } from 'node:test';
import assert from 'node:assert/strict';
import { windowToMin, windowMinutesFor, inWindows, freeSlots } from '../../js/lib/availability.js';
import { parseWindowsText, formatWindows, saveFreeScope, removeFreeRange, summarizeFreeTime, availabilityOf } from '../../js/lib/free-time.js';
import { settingsPatch, changeSetting, displayHoursOf } from '../../js/lib/settings.js';

test('availability parses legacy hour pairs and HH:MM strings with range precedence', () => {
  assert.deepEqual(windowToMin([7, 8]), [420, 480]);
  assert.deepEqual(windowToMin(['07:30', '09:00']), [450, 540]);
  assert.equal(windowToMin(['10:00', '09:00']), null);

  const input = {
    availability: {
      byDay: { 0: [['09:00', '12:00']], 1: [['07:00', '08:00']], 2: [['07:00', '08:00']], 3: [['07:00', '08:00']], 4: [['07:00', '08:00']], 5: [['07:00', '08:00']], 6: [['09:00', '12:00']] },
      ranges: [{ id: 'r1', label: 'Break', from: '2026-12-20', to: '2026-12-26', byDay: { 1: [['10:00', '12:30']], 2: [['10:00', '12:30']] } }],
    },
    overrides: { '2026-12-21': [['14:00', '15:30']] },
  };
  assert.deepEqual(windowMinutesFor(input, '2026-12-17'), [[420, 480]]);
  assert.deepEqual(windowMinutesFor(input, '2026-12-22'), [[600, 750]]);
  assert.deepEqual(windowMinutesFor(input, '2026-12-21'), [[840, 930]]);
});

test('inWindows and freeSlots work at 15-minute resolution alongside busy blocks', () => {
  assert.equal(inWindows([['09:00', '10:30']], { startMin: 570, durationMin: 30 }), true);
  assert.equal(inWindows([['09:00', '10:30']], { startMin: 615, durationMin: 30 }), false);
  const input = {
    availability: { byDay: { 4: [['09:00', '10:30']] } },
    busy: [{ date: '2026-12-17', startMin: 555, durationMin: 30 }],
  };
  assert.deepEqual(freeSlots(input, '2026-12-17', 15), [540, 585, 600, 615]);
});

test('parseWindowsText, formatWindows, saveFreeScope and removeFreeRange manage ranges cleanly', () => {
  const parsed = parseWindowsText('09:00-11:30, 14:00–16:00');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.windows, [['09:00', '11:30'], ['14:00', '16:00']]);
  assert.equal(formatWindows(parsed.windows), '09:00–11:30, 14:00–16:00');
  assert.equal(parseWindowsText('bad').ok, false);

  const base = availabilityOf([], { weekday: [[7, 8]], weekend: [[9, 12]] });
  assert.equal(base.customized, false);
  const withRange = saveFreeScope(base, { scope: 'range', id: 'r1', label: 'Holiday', from: '2026-12-20', to: '2026-12-26', byDay: { ...base.byDay, 1: [['10:00', '13:00']] } });
  assert.equal(withRange.ranges.length, 1);
  assert.match(summarizeFreeTime(withRange, '2026-12-21'), /Holiday/);
  const removed = removeFreeRange(withRange, 'r1');
  assert.equal(removed.ranges.length, 0);
});

test('displayHoursOf and changeSetting validate visible timeline clock bounds', () => {
  assert.deepEqual(displayHoursOf([]), { from: 6, to: 22 });
  assert.deepEqual(settingsPatch([{ id: 'display', dayStartHour: 8, dayEndHour: 23 }]).displayHours, { from: 8, to: 23 });
  assert.deepEqual(changeSetting([], 'dayStartHour', 7), { id: 'display', dayStartHour: 7, dayEndHour: 22 });
  assert.deepEqual(changeSetting([{ id: 'display', dayStartHour: 7, dayEndHour: 22 }], 'dayEndHour', 23), { id: 'display', dayStartHour: 7, dayEndHour: 23 });
  assert.equal(changeSetting([{ id: 'display', dayStartHour: 10, dayEndHour: 22 }], 'dayEndHour', 10), null);
  assert.equal(changeSetting([], 'dayStartHour', 23), null);
});
