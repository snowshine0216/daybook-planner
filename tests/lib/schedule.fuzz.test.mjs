// Property test: for any input, greedy output has no violations except ones caused only by the user's pins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSchedule, llmViolations } from '../../js/lib/schedule.js';
import { greedySchedule } from '../../js/lib/greedy.js';
import { addDays } from '../../js/lib/dates.js';

const rng = (seed) => { const s = { x: seed }; return (n) => { s.x = (s.x * 1103515245 + 12345) % 2147483648; return s.x % n; }; };

const windows = (r) => { const a = 6 + r(8); const b = a + 1 + r(4); const c = b + 1 + r(6); return [[a, b], [c, Math.min(c + 1 + r(4), 23)]]; };

const randomInput = (r) => {
  const days = 3 + r(19);
  const start = addDays('2026-12-14', r(7));
  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
  const pursuits = Array.from({ length: 1 + r(6) }, (_, i) => {
    const min = 1 + r(2);
    return { id: `p${i}`, title: `P${i}`, effortHours: 1 + r(12), deadline: dates[r(days)], minSession: min, maxSession: min + r(3), ...(i > 0 && r(4) === 0 ? { after: `p${r(i)}` } : {}) };
  });
  const busy = Array.from({ length: r(5) }, () => ({ date: dates[r(days)], slot: 6 + r(15), hours: 1 + r(3) }));
  const overrides = r(3) === 0 ? { [dates[r(days)]]: r(2) ? [] : [[9, 11]] } : undefined;
  // Several pins on any pursuit, 1-3h, possibly overlapping, over the cap, or before their prerequisite (T3 grade D10).
  const drawn = r(3) === 0 ? Array.from({ length: 1 + r(3) }, () => ({ pursuitId: pursuits[r(pursuits.length)].id, date: dates[r(days)], slot: 6 + r(14), hours: 1 + r(3) })) : [];
  const pins = drawn.filter((p, i) => drawn.findIndex((q) => JSON.stringify(q) === JSON.stringify(p)) === i);
  return { start, days, availability: { weekday: windows(r), weekend: windows(r) }, overrides, dailyCapHours: 1 + r(5), busy, pursuits, pins };
};

test('greedy never introduces its own violations (500 random inputs)', () => {
  const r = rng(20261215);
  Array.from({ length: 500 }, () => randomInput(r)).forEach((input, i) => {
    const out = greedySchedule(input);
    assert.equal(out.errors, undefined, `case ${i}: generated input must be valid`);
    const own = llmViolations(validateSchedule(input, out));
    assert.deepEqual(own, [], `case ${i}: ${JSON.stringify({ input, out, own }).slice(0, 1500)}`);
  });
});

test('greedy accounts for every hour: placed + reported short = effort (or pins overshoot)', () => {
  const r = rng(7);
  Array.from({ length: 300 }, () => randomInput(r)).forEach((input) => {
    const out = greedySchedule(input);
    assert.equal(out.errors, undefined, JSON.stringify(out.errors));
    input.pursuits.forEach((p) => {
      const placed = out.blocks.filter((b) => b.pursuitId === p.id).reduce((a, b) => a + b.hours, 0);
      const short = out.unscheduled.filter((u) => u.pursuitId === p.id).reduce((a, u) => a + u.hours, 0);
      assert.ok(placed + short === p.effortHours || placed > p.effortHours, JSON.stringify({ p, placed, short }));
    });
  });
});
