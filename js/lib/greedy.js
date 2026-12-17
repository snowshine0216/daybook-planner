// Rule-based fallback scheduler (pure, D1) at 15-min resolution. Handles recurring pursuits + one-off pursuits.
// Pins kept as placed, prerequisites first, one session per day per pass (spreads work).
import { freeSlots, horizonDates } from './availability.js';
import { inputErrors } from './schedule-input.js';
import { formatMin, minToHours, SNAP_MIN } from './time.js';
import {
  blockStartMin, blockDurationMin, blockEndMin, isRecurringPursuit, pursuitNeededMin, pursuitSessionLimits, formatBlockOut,
} from './schedule-blocks.js';

const atMin = (date, min) => `${date}T${formatMin(min)}`;
const cell = (date, m) => `${date}@${m}`;
const sumMin = (blocks) => blocks.reduce((a, b) => a + blockDurationMin(b), 0);

const slotsOf = (b) => {
  const [s, d] = [blockStartMin(b), blockDurationMin(b)];
  return Array.from({ length: Math.round(d / SNAP_MIN) }, (_, i) => s + i * SNAP_MIN);
};

const add = (state, b) => ({
  blocks: [...state.blocks, b],
  taken: new Set([...state.taken, ...slotsOf(b).map((m) => cell(b.date, m))]),
  load: { ...state.load, [b.date]: (state.load[b.date] ?? 0) + blockDurationMin(b) },
});

const initial = (pins, planned = {}) => {
  const baseLoad = Object.fromEntries(Object.entries(planned).map(([d, h]) => [d, Math.round(h * 60)]));
  return pins.reduce(add, { blocks: [], taken: new Set(), load: baseLoad });
};

const BY_DEADLINE = (a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.id.localeCompare(b.id);
const LONGEST_SESSION = (a, b) => pursuitSessionLimits(b)[0] - pursuitSessionLimits(a)[0] || BY_DEADLINE(a, b);
const ORDERS = [BY_DEADLINE, LONGEST_SESSION];

export const pursuitOrder = (pursuits, compare = BY_DEADLINE) => {
  const sorted = [...pursuits].sort(compare);
  const step = (done, rest) => {
    if (!rest.length) return done;
    const next = rest.find((p) => !p.after || done.some((d) => d.id === p.after) || !rest.some((r) => r.id === p.after)) ?? rest[0];
    return step([...done, next], rest.filter((p) => p !== next));
  };
  return step([], sorted);
};

const earliestFor = (state, p) => (p.after
  ? state.blocks.filter((b) => b.pursuitId === p.after).map((b) => atMin(b.date, blockEndMin(b))).sort().at(-1) ?? null : null);

const pinnedDependent = (input, p) => (input.pins ?? []).filter((b) => input.pursuits.some((q) => q.id === b.pursuitId && q.after === p.id))
  .sort((a, b) => atMin(a.date, blockStartMin(a)).localeCompare(atMin(b.date, blockStartMin(b))))[0] ?? null;
const latestFor = (input, p) => { const d = pinnedDependent(input, p); return d ? atMin(d.date, blockStartMin(d)) : null; };

const runs = (slots) => slots.reduce((acc, m) => {
  const last = acc.at(-1);
  return last && last.at(-1) === m - SNAP_MIN ? [...acc.slice(0, -1), [...last, m]] : [...acc, [m]];
}, []);

const fitScore = (len, want) => (len >= want ? len - want : 1000 + want - len);
const bestFit = (cands, want) => cands.reduce((best, r) => (!best || fitScore(r.length * SNAP_MIN, want) < fitScore(best.length * SNAP_MIN, want) ? r : best), null);
const firstFit = (cands) => cands[0] ?? null;
const STRATEGIES = ORDERS.flatMap((order) => [bestFit, firstFit].map((fitFn) => ({ order, fitFn })));

const freeRunsOn = (input, state, p, date) => {
  const [earliest, latest] = [earliestFor(state, p), latestFor(input, p)];
  const slots = freeSlots(input, date, SNAP_MIN).filter((m) => !state.taken.has(cell(date, m))
    && (!earliest || atMin(date, m) >= earliest) && (!latest || atMin(date, m + SNAP_MIN) <= latest));
  return runs(slots);
};

const placeSession = (input, fitFn, state, p, date, remainingMin, legacy) => {
  const [minM, maxM] = pursuitSessionLimits(p);
  const capLeft = input.dailyCapHours * 60 - (state.load[date] ?? 0);
  const want = Math.min(maxM, remainingMin, capLeft);
  if (want < minM) return null;
  const cands = freeRunsOn(input, state, p, date).filter((r) => r.length * SNAP_MIN >= minM);
  const run = fitFn(cands, want);
  if (!run) return null;
  const raw = Math.min(want, run.length * SNAP_MIN);
  const dur = legacy ? Math.floor(raw / 60) * 60 : Math.floor(raw / SNAP_MIN) * SNAP_MIN;
  return dur >= minM ? formatBlockOut(p.id, date, run[0], dur, legacy) : null;
};

const shortEntry = (p, mins, reason) => (mins % 60 === 0 && !isRecurringPursuit(p)
  ? { pursuitId: p.id, hours: mins / 60, reason }
  : { pursuitId: p.id, hours: minToHours(mins), minutes: mins, reason });

const scheduleRecurring = (input, fitFn, acc, p) => {
  const pinnedDates = new Set(acc.state.blocks.filter((b) => b.pursuitId === p.id).map((b) => b.date));
  const dates = (p.cadence === 'weekly' ? p.allowedDates : p.requiredDates).filter((d) => !pinnedDates.has(d));
  const need = p.cadence === 'weekly' ? Math.max(0, p.timesPerWeek - pinnedDates.size) : dates.length;
  const done = dates.reduce((s, date) => {
    if (s.placed >= need) return s;
    const b = placeSession(input, fitFn, s.state, p, date, p.sessionMinutes, false);
    return b ? { state: add(s.state, b), placed: s.placed + 1 } : s;
  }, { state: acc.state, placed: 0 });
  const miss = (need - done.placed) * p.sessionMinutes;
  const short = miss > 0 ? [shortEntry(p, miss, 'not enough free time or daily cap on scheduled days')] : [];
  return { state: done.state, unscheduled: [...acc.unscheduled, ...short] };
};

const pass = (input, fitFn, start, p, dates, legacy) => dates.reduce((acc, date) => {
  if (acc.remaining <= 0) return acc;
  const b = placeSession(input, fitFn, acc.state, p, date, acc.remaining, legacy);
  return b ? { state: add(acc.state, b), remaining: acc.remaining - blockDurationMin(b) } : acc;
}, start);

const fill = (input, fitFn, acc, p, dates, legacy) => {
  const next = pass(input, fitFn, acc, p, dates, legacy);
  return next.remaining === 0 || next.remaining === acc.remaining ? next : fill(input, fitFn, next, p, dates, legacy);
};

const shortReason = (input, p) => {
  const d = pinnedDependent(input, p);
  return d ? `must finish before your pinned ${d.pursuitId} block on ${d.date} at ${formatMin(blockStartMin(d))}`
    : 'the rule-based scheduler could not fit these hours before the deadline (free time, daily cap, session length)';
};

const scheduleOneOff = (input, fitFn, acc, p) => {
  const dates = horizonDates(input).filter((d) => d <= p.deadline);
  const pinned = sumMin(acc.state.blocks.filter((b) => b.pursuitId === p.id));
  const legacy = !Number.isInteger(p.effortMinutes) && !Number.isInteger(p.minSessionMinutes);
  const done = fill(input, fitFn, { state: acc.state, remaining: Math.max(pursuitNeededMin(p) - pinned, 0) }, p, dates, legacy);
  const short = done.remaining > 0 ? [shortEntry(p, done.remaining, shortReason(input, p))] : [];
  return { state: done.state, unscheduled: [...acc.unscheduled, ...short] };
};

const schedulePursuit = (input, fitFn) => (acc, p) => (isRecurringPursuit(p)
  ? scheduleRecurring(input, fitFn, acc, p) : scheduleOneOff(input, fitFn, acc, p));

const shortfall = (out) => out.unscheduled.reduce((a, u) => a + (Number.isInteger(u.minutes) ? u.minutes : Math.round((u.hours ?? 0) * 60)), 0);

const run = (input, pins, { order, fitFn }) => {
  const ordered = [...input.pursuits.filter(isRecurringPursuit), ...pursuitOrder(input.pursuits.filter((p) => !isRecurringPursuit(p)), order)];
  return ordered.reduce(schedulePursuit(input, fitFn), { state: initial(pins, input.planned), unscheduled: [] });
};

export const greedySchedule = (input, pins = input?.pins ?? []) => {
  const errors = inputErrors({ ...input, pins });
  if (errors.length) return { blocks: [], unscheduled: [], errors, notes: 'Input has errors; nothing was scheduled.' };
  const withPins = { ...input, pins };
  const best = STRATEGIES.map((s) => run(withPins, pins.map((b) => ({ ...b })), s))
    .reduce((a, b) => (shortfall(b) < shortfall(a) ? b : a));
  const blocks = [...best.state.blocks].sort((a, b) => a.date.localeCompare(b.date) || blockStartMin(a) - blockStartMin(b));
  return { blocks, unscheduled: best.unscheduled, notes: 'Placed by the rule-based scheduler.' };
};
