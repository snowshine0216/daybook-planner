import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseClock, formatMin, formatRangeMin, formatDuration, clampDurationMin,
  isTimedItem, itemStartMin, itemDurationMin, itemEndMin, minToHours, snapMin,
} from '../../js/lib/time.js';

test('parseClock parses HH:MM and H:MM and rejects invalid clocks', () => {
  assert.equal(parseClock('09:30'), 570);
  assert.equal(parseClock('9:05'), 545);
  assert.equal(parseClock('00:00'), 0);
  assert.equal(parseClock('23:59'), 1439);
  assert.equal(parseClock('24:00'), 1440);
  assert.equal(parseClock('24:15'), null);
  assert.equal(parseClock('25:00'), null);
  assert.equal(parseClock('09:60'), null);
  assert.equal(parseClock('9'), null);
  assert.equal(parseClock(''), null);
});

test('formatMin, formatRangeMin and formatDuration format cleanly', () => {
  assert.equal(formatMin(570), '09:30');
  assert.equal(formatMin(1440), '24:00');
  assert.equal(formatRangeMin(570, 30), '09:30–10:00');
  assert.equal(formatDuration(15), '15m');
  assert.equal(formatDuration(30), '30m');
  assert.equal(formatDuration(60), '1h');
  assert.equal(formatDuration(90), '1h 30m');
  assert.equal(formatDuration(120), '2h');
});

test('clampDurationMin enforces 5..720 and never crosses midnight', () => {
  assert.equal(clampDurationMin(30, 570), 30);
  assert.equal(clampDurationMin(2, 570), 5);
  assert.equal(clampDurationMin(900, 0), 720);
  assert.equal(clampDurationMin(60, 1410), 30);
  assert.equal(clampDurationMin(10, 1438), 2);
});

test('item helpers stay backward-compatible with legacy whole-hour items', () => {
  const legacy = { slot: 14, hours: 2 };
  assert.equal(isTimedItem(legacy), true);
  assert.equal(itemStartMin(legacy), 840);
  assert.equal(itemDurationMin(legacy), 120);
  assert.equal(itemEndMin(legacy), 960);

  const minute = { slot: 9, startMin: 570, durationMin: 30, hours: 0.5 };
  assert.equal(isTimedItem(minute), true);
  assert.equal(itemStartMin(minute), 570);
  assert.equal(itemDurationMin(minute), 30);
  assert.equal(itemEndMin(minute), 600);

  const untimed = { slot: null, hours: 1 };
  assert.equal(isTimedItem(untimed), false);
  assert.equal(itemStartMin(untimed), null);
});

test('minToHours and snapMin compute clean values', () => {
  assert.equal(minToHours(30), 0.5);
  assert.equal(minToHours(15), 0.25);
  assert.equal(minToHours(45), 0.75);
  assert.equal(minToHours(90), 1.5);
  assert.equal(snapMin(562), 555);
  assert.equal(snapMin(563), 570);
});
