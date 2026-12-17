// Extended seeded property tests (C07, D3): minute offsets, competing ranges, blocked days, caps & recurrence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSchedule, llmViolations } from '../../js/lib/schedule.js';
import { greedySchedule } from '../../js/lib/greedy.js';
import { blockDurationMin, pursuitNeededMin, shortMinutes } from '../../js/lib/schedule-blocks.js';
import { windowsFor } from '../../js/lib/availability.js';
import { addDays } from '../../js/lib/dates.js';
import { formatMin } from '../../js/lib/time.js';
import { newSeries, expandDates, materializeMissing, deleteOneOccurrence } from '../../js/lib/recurrence.js';

const rng = (seed) => { const s = { x: seed >>> 0 }; return (n) => { s.x = (s.x * 1664525 + 1013904223) >>> 0; return s.x % n; }; };
const minWin = (r) => { const a = (7 + r(6)) * 60 + r(4) * 15; const b = a + 45 + r(8) * 15; return [formatMin(a), formatMin(Math.min(b, 1410))]; };
const byDayMap = (r) => Object.fromEntries(Array.from({ length: 7 }, (_, d) => [d, r(4) === 0 ? [] : [minWin(r)]]));

const makePursuit = (r, i, dates) => {
  if (r(2) === 0) {
    const sm = [15, 30, 45, 60, 90][r(5)];
    return r(2) === 0
      ? { id: `r${i}`, scheduleType: 'recurring', cadence: 'weekly', timesPerWeek: 1 + r(Math.min(4, dates.length)), allowedDates: dates, sessionMinutes: sm }
      : { id: `r${i}`, scheduleType: 'recurring', cadence: 'daily', requiredDates: dates.filter(() => r(2) === 0), sessionMinutes: sm };
  }
  const min = 1 + r(2);
  return { id: `p${i}`, effortHours: 1 + r(6), deadline: dates[r(dates.length)], minSession: min, maxSession: min + r(2) };
};

const minuteInput = (r) => {
  const days = 3 + r(7);
  const start = addDays('2026-12-14', r(10));
  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
  const ranges = r(2) ? [
    { from: dates[0], to: dates.at(-1), byDay: byDayMap(r) },
    { from: dates[Math.floor(days / 2)], to: dates.at(-1), byDay: byDayMap(r) },
  ] : [];
  const overrides = r(2) ? { [dates[r(days)]]: [] } : {};
  const busy = Array.from({ length: r(4) }, () => ({ date: dates[r(days)], startMin: (8 + r(10)) * 60 + r(4) * 15, durationMin: 15 * (1 + r(6)) }));
  const pursuits = Array.from({ length: 1 + r(4) }, (_, i) => makePursuit(r, i, dates));
  const planned = r(2) ? { [dates[r(days)]]: [0.25, 0.5, 1][r(3)] } : {};
  return { start, days, availability: { byDay: byDayMap(r), ranges }, overrides, dailyCapHours: 1 + r(4), busy, pursuits, pins: [], planned };
};

test('minute-level seeded fuzz (400 cases): zero scheduler violations, exact minute accounting and explicit reasons (C07)', () => {
  const r = rng(20261217);
  let infeasibleCount = 0;
  for (let i = 0; i < 400; i += 1) {
    const input = minuteInput(r);
    const out = greedySchedule(input);
    assert.equal(out.errors, undefined, `seed case ${i}`);
    assert.deepEqual(llmViolations(validateSchedule(input, out)), [], `seed case ${i}`);
    if (out.unscheduled.length) infeasibleCount += 1;
    for (const u of out.unscheduled) assert.ok(typeof u.reason === 'string' && u.reason.length > 0, `case ${i} missing reason`);
    for (const p of input.pursuits) {
      const placed = out.blocks.filter((b) => b.pursuitId === p.id).reduce((a, b) => a + blockDurationMin(b), 0);
      const short = out.unscheduled.filter((u) => u.pursuitId === p.id).reduce((a, u) => a + shortMinutes(u), 0);
      assert.equal(placed + short, pursuitNeededMin(p), `case ${i} ${p.id}`);
    }
  }
  assert.ok(infeasibleCount > 20, 'generator must exercise infeasible schedules');
});

test('seeded fuzzing is deterministic across identical seeds (C07)', () => {
  const a = Array.from({ length: 20 }, () => greedySchedule(minuteInput(rng(999))));
  const b = Array.from({ length: 20 }, () => greedySchedule(minuteInput(rng(999))));
  assert.deepEqual(a, b);
});

test('availability precedence honors override > last matching range > default template (C07)', () => {
  const input = {
    availability: {
      byDay: { 1: [['09:00', '10:00']] },
      ranges: [
        { from: '2026-12-14', to: '2026-12-20', byDay: { 1: [['10:00', '11:00']] } },
        { from: '2026-12-14', to: '2026-12-16', byDay: { 1: [['14:15', '15:30']] } },
      ],
    },
    overrides: { '2026-12-14': [] },
  };
  assert.deepEqual(windowsFor(input, '2026-12-14'), []);
  assert.deepEqual(windowsFor({ ...input, overrides: {} }, '2026-12-14'), [['14:15', '15:30']]);
  assert.deepEqual(windowsFor({ ...input, overrides: {} }, '2026-12-21'), [['09:00', '10:00']]);
});

test('recurrence expansion respects exceptions and idempotent materialization across 100 seeds (C07)', () => {
  const r = rng(42);
  let seq = 0;
  for (let i = 0; i < 100; i += 1) {
    const cad = ['daily', 'weekdays', 'weekly', 'days'][r(4)];
    const s = newSeries({ title: `S${i}`, startDate: '2026-12-14', startMin: 555, durationMin: 30, rule: { cadence: cad, days: [1, 3, 5] } }, 'now', `s${i}`);
    const first = materializeMissing([s], [], '2026-12-14', '2026-12-27', 'now', () => `it${seq += 1}`);
    assert.deepEqual(materializeMissing([s], first, '2026-12-14', '2026-12-27', 'now', () => `it${seq += 1}`), []);
    if (first.length) {
      const { series: updated } = deleteOneOccurrence(s, first[0], 'now');
      assert.ok(!expandDates(updated, '2026-12-14', '2026-12-27').includes(first[0].date));
    }
  }
});
