// Independent test-only reference checker & small exact enumerator (C08, D3).
// Deliberately imports NO validation helpers from js/lib/schedule.js or js/lib/schedule-blocks.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greedySchedule } from '../../js/lib/greedy.js';
import { validateSchedule } from '../../js/lib/schedule.js';

const toMin = (v) => (typeof v === 'number' ? v * 60 : Number(v.split(':')[0]) * 60 + Number(v.split(':')[1]));
const startOf = (b) => (Number.isInteger(b.startMin) ? b.startMin : typeof b.start === 'string' ? toMin(b.start) : b.slot * 60);
const durOf = (b) => (Number.isInteger(b.durationMin) ? b.durationMin : Number.isInteger(b.minutes) ? b.minutes : b.hours * 60);
const sameBlk = (a, b) => a.pursuitId === b.pursuitId && a.date === b.date && startOf(a) === startOf(b) && durOf(a) === durOf(b);

const refWindows = (input, date) => {
  if (input.overrides && Object.hasOwn(input.overrides, date)) return input.overrides[date];
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  const ranges = input.ranges ?? input.availability?.ranges ?? [];
  const hit = [...ranges].reverse().find((r) => r.from <= date && date <= r.to);
  if (hit) return hit.byDay[dow] ?? [];
  if (input.availability?.byDay) return input.availability.byDay[dow] ?? [];
  return [0, 6].includes(dow) ? (input.availability?.weekend ?? []) : (input.availability?.weekday ?? []);
};

const checkBlockRef = (input, b, isPin) => {
  const [s, d] = [startOf(b), durOf(b)];
  if (!Number.isInteger(s) || !Number.isInteger(d) || s < 0 || d <= 0 || s + d > 1440) return ['midnight_overflow'];
  const errs = [];
  const wins = refWindows(input, b.date).map(([a, z]) => [toMin(a), toMin(z)]);
  if (!wins.some(([a, z]) => s >= a && s + d <= z)) errs.push(isPin ? 'manual_override:free' : 'outside_free');
  if ((input.busy ?? []).some((e) => e.date === b.date && s < startOf(e) + durOf(e) && startOf(e) < s + d)) {
    errs.push(isPin ? 'manual_override:busy' : 'busy_overlap');
  }
  return errs;
};

const checkRecurringRef = (input, blocks) => {
  const seen = new Set();
  return blocks.flatMap((b) => {
    const p = input.pursuits.find((q) => q.id === b.pursuitId);
    if (p?.scheduleType !== 'recurring') return [];
    const ok = p.cadence === 'weekly' ? p.allowedDates : p.requiredDates;
    const key = `${p.id}|${b.date}`;
    const errs = [...(ok.includes(b.date) ? [] : ['recurring_date']), ...(seen.has(key) ? ['recurring_duplicate'] : [])];
    seen.add(key);
    return errs;
  });
};

const checkCapsRef = (input, blocks, pins) => {
  const days = [...new Set(blocks.map((b) => b.date))];
  return days.flatMap((date) => {
    const mine = blocks.filter((b) => b.date === date);
    const mins = mine.reduce((a, b) => a + durOf(b), 0) + Math.round((input.planned?.[date] ?? 0) * 60);
    if (mins <= input.dailyCapHours * 60) return [];
    return [mine.every((b) => pins.some((p) => sameBlk(p, b))) ? 'manual_override:cap' : 'daily_cap'];
  });
};

const checkPairsRef = (blocks, pins) => blocks.flatMap((a, i) => blocks.slice(i + 1).flatMap((b) => {
  if (a.date !== b.date || startOf(a) >= startOf(b) + durOf(b) || startOf(b) >= startOf(a) + durOf(a)) return [];
  const bothPinned = [a, b].every(block => pins.some(pin => sameBlk(pin, block)));
  return [bothPinned ? 'manual_override:overlap' : 'generated_overlap'];
}));

const refCheck = (input, proposal) => {
  const pins = input.pins ?? [];
  return [
    ...pins.filter((p) => !proposal.blocks.some((b) => sameBlk(p, b))).map(() => 'pin_moved'),
    ...proposal.blocks.flatMap((b) => checkBlockRef(input, b, pins.some((p) => sameBlk(p, b)))),
    ...checkRecurringRef(input, proposal.blocks),
    ...checkCapsRef(input, proposal.blocks, pins),
    ...checkPairsRef(proposal.blocks, pins),
  ];
};

const freeHourSlots = (input) => {
  const dates = Array.from({ length: input.days }, (_, i) => `2026-12-${String(14 + i).padStart(2, '0')}`);
  return dates.flatMap((d) => refWindows(input, d).flatMap(([a, z]) => {
    const list = [];
    for (let m = toMin(a); m + 60 <= toMin(z); m += 60) {
      if (!(input.busy ?? []).some((e) => e.date === d && m < startOf(e) + durOf(e) && startOf(e) < m + 60)) list.push({ date: d, startMin: m });
    }
    return list;
  }));
};

const exactFeasible = (input) => {
  const slots = freeHourSlots(input);
  const need = input.pursuits.flatMap((p) => Array.from({ length: p.effortHours }, () => p));
  const search = (idx, used, load) => {
    if (idx === need.length) return true;
    const p = need[idx];
    for (let i = 0; i < slots.length; i += 1) {
      const s = slots[i];
      if (used.has(i) || s.date > p.deadline || (load[s.date] ?? 0) + 60 > input.dailyCapHours * 60) continue;
      used.add(i); load[s.date] = (load[s.date] ?? 0) + 60;
      if (search(idx + 1, used, load)) return true;
      load[s.date] -= 60; used.delete(i);
    }
    return false;
  };
  return search(0, new Set(), {});
};

const assertMinutes = (input, out, feasible) => {
  for (const p of input.pursuits) {
    const placed = out.blocks.filter((b) => b.pursuitId === p.id).reduce((sum, b) => sum + durOf(b), 0);
    const remaining = out.unscheduled.filter((u) => u.pursuitId === p.id).reduce((sum, u) => sum + (u.minutes ?? u.hours * 60), 0);
    assert.equal(placed + remaining, p.effortHours * 60, 'all requested minutes must be accounted for');
    if (feasible) assert.equal(placed, p.effortHours * 60, 'feasible control must schedule all requested minutes');
  }
};

test('differential exact check: small feasible & infeasible cases agree with independent reference (C08)', () => {
  const base = { start: '2026-12-14', days: 2, availability: { weekday: [[9, 11]], weekend: [] }, busy: [], pins: [] };
  const cases = [
    { ...base, dailyCapHours: 2, pursuits: [{ id: 'p1', effortHours: 2, deadline: '2026-12-15', minSession: 1, maxSession: 1 }] },
    { ...base, dailyCapHours: 1, pursuits: [{ id: 'p1', effortHours: 3, deadline: '2026-12-15', minSession: 1, maxSession: 1 }] },
    { ...base, dailyCapHours: 2, busy: [{ date: '2026-12-14', slot: 9, hours: 2 }], pursuits: [{ id: 'p1', effortHours: 2, deadline: '2026-12-14', minSession: 1, maxSession: 1 }] },
    { ...base, dailyCapHours: 2, pursuits: [{ id: 'p1', effortHours: 2, deadline: '2026-12-14', minSession: 1, maxSession: 1 }, { id: 'p2', effortHours: 2, deadline: '2026-12-15', minSession: 1, maxSession: 1 }] },
  ];
  for (const input of cases) {
    const feasible = exactFeasible(input);
    const out = greedySchedule(input);
    assert.deepEqual(refCheck(input, out).filter((e) => !e.startsWith('manual_override:')), []);
    if (!feasible) assert.ok(out.unscheduled.length > 0, 'infeasible case must report unscheduled work');
    if (feasible) assert.deepEqual(out.unscheduled, [], 'feasible control must place every minute');
    assertMinutes(input, out, feasible);
  }
});

test('independent reference detects moved pins, midnight overflow and bad recurrence while allowing manual overrides (C08)', () => {
  const pin = { pursuitId: 'p1', date: '2026-12-14', startMin: 540, durationMin: 60 };
  const input = {
    start: '2026-12-14', days: 2, dailyCapHours: 2,
    availability: { weekday: [['09:00', '11:00']], weekend: [] },
    busy: [{ date: '2026-12-14', startMin: 540, durationMin: 60 }],
    pursuits: [
      { id: 'p1', effortHours: 1, deadline: '2026-12-15', minSession: 1, maxSession: 1 },
      { id: 'r1', scheduleType: 'recurring', cadence: 'daily', requiredDates: ['2026-12-14'], sessionMinutes: 30 },
    ],
    pins: [pin],
  };
  assert.ok(refCheck(input, { blocks: [] }).includes('pin_moved'));
  assert.ok(refCheck(input, { blocks: [pin, { pursuitId: 'r1', date: '2026-12-14', startMin: 1410, durationMin: 60 }] }).includes('midnight_overflow'));
  assert.ok(refCheck(input, { blocks: [pin, { pursuitId: 'r1', date: '2026-12-15', startMin: 600, durationMin: 30 }] }).includes('recurring_date'));
  assert.ok(refCheck(input, { blocks: [pin, { pursuitId: 'r1', date: '2026-12-14', startMin: 600, durationMin: 30 }, { pursuitId: 'r1', date: '2026-12-14', startMin: 630, durationMin: 30 }] }).includes('recurring_duplicate'));
  const manual = { blocks: [pin, { pursuitId: 'r1', date: '2026-12-14', startMin: 600, durationMin: 30 }], unscheduled: [] };
  assert.deepEqual(refCheck(input, manual), ['manual_override:busy']);
  assert.deepEqual(validateSchedule(input, manual).map((v) => [v.code, v.pin]), [['overlap', true]]);
});

test('independent reference rejects generated pair overlap with correct minutes and spare capacity', () => {
  const input = { start: '2026-12-14', days: 1, dailyCapHours: 3,
    availability: { weekday: [[9, 12]], weekend: [] },
    pursuits: [{ id: 'p1', effortHours: 2, deadline: '2026-12-14', minSession: 1, maxSession: 1 }] };
  const block = { pursuitId: 'p1', date: input.start, startMin: 540, durationMin: 60 };
  const proposal = { blocks: [block, { ...block }], unscheduled: [] };
  assertMinutes(input, proposal, true);
  assert.equal(exactFeasible(input), true);
  assert.deepEqual(refCheck(input, proposal), ['generated_overlap']);
  assert.deepEqual(refCheck(input, { ...proposal, blocks: [block, { ...block, startMin: 600 }] }), []);
  assert.deepEqual(refCheck(input, { ...proposal, blocks: [block, { ...block, startMin: 570 }] }), ['generated_overlap']);
  assert.deepEqual(refCheck(input, { ...proposal, blocks: [block, { ...block, date: '2026-12-15' }] }), []);
});
