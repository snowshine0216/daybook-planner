// Rule-based fallback scheduler (pure, D1) at 15-min resolution. Handles recurring pursuits + one-off pursuits.
// Pins kept as placed, prerequisites first, one session per day per pass (spreads work).
import { freeSlots, horizonDates } from './availability.js';
import { inputErrors } from './schedule-input.js';
import { formatMin, minToHours, SNAP_MIN } from './time.js';
import {
  blockStartMin, blockDurationMin, blockEndMin, isRecurringPursuit, pursuitNeededMin, pursuitSessionLimits, formatBlockOut,
} from './schedule-blocks.js';

/** @typedef {import('./schedule-types.js').ScheduleInput} ScheduleInput */
/** @typedef {import('./schedule-types.js').ScheduleBlock} ScheduleBlock */
/** @typedef {import('./schedule-types.js').ScheduleProposal} ScheduleProposal */
/** @typedef {import('./schedule-types.js').Pursuit} Pursuit */
/** @typedef {import('./schedule-types.js').UnscheduledEntry} UnscheduledEntry */
/** @typedef {{ blocks: ScheduleBlock[], taken: Set<string>, load: Record<string, number> }} GreedyState */
/** @typedef {{ state: GreedyState, unscheduled: UnscheduledEntry[] }} GreedyAcc */
/** @typedef {(cands: number[][], want: number) => number[] | null} FitFn */

/** @param {string} date @param {number} min */
const atMin = (date, min) => `${date}T${formatMin(min)}`;
/** @param {string} date @param {number} m */
const cell = (date, m) => `${date}@${m}`;
/** @param {ScheduleBlock[]} blocks */
const sumMin = (blocks) => blocks.reduce((a, b) => a + (blockDurationMin(b) ?? 0), 0);

/** @param {ScheduleBlock} b @returns {number[]} */
const slotsOf = (b) => {
  const [s, d] = [blockStartMin(b) ?? 0, blockDurationMin(b) ?? 0];
  return Array.from({ length: Math.round(d / SNAP_MIN) }, (_, i) => s + i * SNAP_MIN);
};

/** @param {GreedyState} state @param {ScheduleBlock} b @returns {GreedyState} */
const add = (state, b) => ({
  blocks: [...state.blocks, b],
  taken: new Set([...state.taken, ...slotsOf(b).map((m) => cell(b.date, m))]),
  load: { ...state.load, [b.date]: (state.load[b.date] ?? 0) + (blockDurationMin(b) ?? 0) },
});

/** @param {ScheduleBlock[]} pins @param {Record<string, number>} [planned] @returns {GreedyState} */
const initial = (pins, planned = {}) => {
  const baseLoad = Object.fromEntries(Object.entries(planned).map(([d, h]) => [d, Math.round(h * 60)]));
  return pins.reduce(add, { blocks: [], taken: new Set(), load: baseLoad });
};

/** @param {Pursuit} a @param {Pursuit} b */
const BY_DEADLINE = (a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.id.localeCompare(b.id);
/** @param {Pursuit} a @param {Pursuit} b */
const LONGEST_SESSION = (a, b) => pursuitSessionLimits(b)[0] - pursuitSessionLimits(a)[0] || BY_DEADLINE(a, b);
const ORDERS = [BY_DEADLINE, LONGEST_SESSION];

/** @param {Pursuit[]} pursuits @param {(a: Pursuit, b: Pursuit) => number} [compare] @returns {Pursuit[]} */
export const pursuitOrder = (pursuits, compare = BY_DEADLINE) => {
  const sorted = [...pursuits].sort(compare);
  /** @param {Pursuit[]} done @param {Pursuit[]} rest @returns {Pursuit[]} */
  const step = (done, rest) => {
    if (!rest.length) return done;
    const next = rest.find((p) => !p.after || done.some((d) => d.id === p.after) || !rest.some((r) => r.id === p.after)) ?? rest[0];
    return step([...done, next], rest.filter((p) => p !== next));
  };
  return step([], sorted);
};

/** @param {GreedyState} state @param {Pursuit} p */
const earliestFor = (state, p) => (p.after
  ? state.blocks.filter((b) => b.pursuitId === p.after).map((b) => atMin(b.date, blockEndMin(b) ?? 0)).sort().at(-1) ?? null : null);

/** @param {ScheduleInput} input @param {Pursuit} p */
const pinnedDependent = (input, p) => (input.pins ?? []).filter((b) => input.pursuits.some((q) => q.id === b.pursuitId && q.after === p.id))
  .sort((a, b) => atMin(a.date, blockStartMin(a) ?? 0).localeCompare(atMin(b.date, blockStartMin(b) ?? 0)))[0] ?? null;
/** @param {ScheduleInput} input @param {Pursuit} p */
const latestFor = (input, p) => { const d = pinnedDependent(input, p); return d ? atMin(d.date, blockStartMin(d) ?? 0) : null; };

/** @param {number[]} slots @returns {number[][]} */
const runs = (slots) => slots.reduce((/** @type {number[][]} */ acc, m) => {
  const last = acc.at(-1);
  return last && last.at(-1) === m - SNAP_MIN ? [...acc.slice(0, -1), [...last, m]] : [...acc, [m]];
}, []);

/** @param {number} len @param {number} want */
const fitScore = (len, want) => (len >= want ? len - want : 1000 + want - len);
/** @type {FitFn} */
const bestFit = (cands, want) => cands.reduce((/** @type {number[] | null} */ best, r) => (!best || fitScore(r.length * SNAP_MIN, want) < fitScore(best.length * SNAP_MIN, want) ? r : best), null);
/** @type {FitFn} */
const firstFit = (cands) => cands[0] ?? null;
const STRATEGIES = ORDERS.flatMap((order) => [bestFit, firstFit].map((fitFn) => ({ order, fitFn })));

/** @param {ScheduleInput} input @param {GreedyState} state @param {Pursuit} p @param {string} date */
const freeRunsOn = (input, state, p, date) => {
  const [earliest, latest] = [earliestFor(state, p), latestFor(input, p)];
  const slots = freeSlots(input, date, SNAP_MIN).filter((m) => !state.taken.has(cell(date, m))
    && (!earliest || atMin(date, m) >= earliest) && (!latest || atMin(date, m + SNAP_MIN) <= latest));
  return runs(slots);
};

/** @param {ScheduleInput} input @param {FitFn} fitFn @param {GreedyState} state @param {Pursuit} p @param {string} date @param {number} remainingMin @param {boolean} legacy */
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

/** @param {Pursuit} p @param {number} mins @param {string} reason @returns {UnscheduledEntry} */
const shortEntry = (p, mins, reason) => (mins % 60 === 0 && !isRecurringPursuit(p)
  ? { pursuitId: p.id, hours: mins / 60, reason }
  : { pursuitId: p.id, hours: minToHours(mins), minutes: mins, reason });

/** @param {ScheduleInput} input @param {FitFn} fitFn @param {GreedyAcc} acc @param {Pursuit} p @returns {GreedyAcc} */
const scheduleRecurring = (input, fitFn, acc, p) => {
  const pinnedDates = new Set(acc.state.blocks.filter((b) => b.pursuitId === p.id).map((b) => b.date));
  const dates = (p.cadence === 'weekly' ? (p.allowedDates ?? []) : (p.requiredDates ?? [])).filter((d) => !pinnedDates.has(d));
  const need = p.cadence === 'weekly' ? Math.max(0, (p.timesPerWeek ?? 0) - pinnedDates.size) : dates.length;
  const done = dates.reduce((s, date) => {
    if (s.placed >= need) return s;
    const b = placeSession(input, fitFn, s.state, p, date, p.sessionMinutes ?? 60, false);
    return b ? { state: add(s.state, b), placed: s.placed + 1 } : s;
  }, { state: acc.state, placed: 0 });
  const miss = (need - done.placed) * (p.sessionMinutes ?? 60);
  const short = miss > 0 ? [shortEntry(p, miss, 'not enough free time or daily cap on scheduled days')] : [];
  return { state: done.state, unscheduled: [...acc.unscheduled, ...short] };
};

/** @param {ScheduleInput} input @param {FitFn} fitFn @param {{ state: GreedyState, remaining: number }} start @param {Pursuit} p @param {string[]} dates @param {boolean} legacy */
const pass = (input, fitFn, start, p, dates, legacy) => dates.reduce((acc, date) => {
  if (acc.remaining <= 0) return acc;
  const b = placeSession(input, fitFn, acc.state, p, date, acc.remaining, legacy);
  return b ? { state: add(acc.state, b), remaining: acc.remaining - (blockDurationMin(b) ?? 0) } : acc;
}, start);

/** @param {ScheduleInput} input @param {FitFn} fitFn @param {{ state: GreedyState, remaining: number }} acc @param {Pursuit} p @param {string[]} dates @param {boolean} legacy @returns {{ state: GreedyState, remaining: number }} */
const fill = (input, fitFn, acc, p, dates, legacy) => {
  const next = pass(input, fitFn, acc, p, dates, legacy);
  return next.remaining === 0 || next.remaining === acc.remaining ? next : fill(input, fitFn, next, p, dates, legacy);
};

/** @param {ScheduleInput} input @param {Pursuit} p */
const shortReason = (input, p) => {
  const d = pinnedDependent(input, p);
  return d ? `must finish before your pinned ${d.pursuitId} block on ${d.date} at ${formatMin(blockStartMin(d) ?? 0)}`
    : 'the rule-based scheduler could not fit these hours before the deadline (free time, daily cap, session length)';
};

/** @param {ScheduleInput} input @param {FitFn} fitFn @param {GreedyAcc} acc @param {Pursuit} p @returns {GreedyAcc} */
const scheduleOneOff = (input, fitFn, acc, p) => {
  const dates = horizonDates(input).filter((d) => !p.deadline || d <= p.deadline);
  const pinned = sumMin(acc.state.blocks.filter((b) => b.pursuitId === p.id));
  const legacy = !Number.isInteger(p.effortMinutes) && !Number.isInteger(p.minSessionMinutes);
  const done = fill(input, fitFn, { state: acc.state, remaining: Math.max(pursuitNeededMin(p) - pinned, 0) }, p, dates, legacy);
  const short = done.remaining > 0 ? [shortEntry(p, done.remaining, shortReason(input, p))] : [];
  return { state: done.state, unscheduled: [...acc.unscheduled, ...short] };
};

/** @param {ScheduleInput} input @param {FitFn} fitFn @returns {(acc: GreedyAcc, p: Pursuit) => GreedyAcc} */
const schedulePursuit = (input, fitFn) => (acc, p) => (isRecurringPursuit(p)
  ? scheduleRecurring(input, fitFn, acc, p) : scheduleOneOff(input, fitFn, acc, p));

/** @param {GreedyAcc} out */
const shortfall = (out) => out.unscheduled.reduce((a, u) => a + (Number.isInteger(u.minutes) ? /** @type {number} */ (u.minutes) : Math.round((u.hours ?? 0) * 60)), 0);

/** @param {ScheduleInput} input @param {ScheduleBlock[]} pins @param {{ order: (a: Pursuit, b: Pursuit) => number, fitFn: FitFn }} strat */
const run = (input, pins, { order, fitFn }) => {
  const ordered = [...input.pursuits.filter(isRecurringPursuit), ...pursuitOrder(input.pursuits.filter((p) => !isRecurringPursuit(p)), order)];
  return ordered.reduce(schedulePursuit(input, fitFn), { state: initial(pins, input.planned), unscheduled: [] });
};

/** @param {ScheduleInput} input @param {ScheduleBlock[]} [pins] @returns {ScheduleProposal} */
export const greedySchedule = (input, pins = input?.pins ?? []) => {
  const errors = inputErrors({ ...input, pins });
  if (errors.length) return { blocks: [], unscheduled: [], errors, notes: 'Input has errors; nothing was scheduled.' };
  const withPins = { ...input, pins };
  const best = STRATEGIES.map((s) => run(withPins, pins.map((b) => ({ ...b })), s))
    .reduce((a, b) => (shortfall(b) < shortfall(a) ? b : a));
  const blocks = [...best.state.blocks].sort((a, b) => a.date.localeCompare(b.date) || (blockStartMin(a) ?? 0) - (blockStartMin(b) ?? 0));
  return { blocks, unscheduled: best.unscheduled, notes: 'Placed by the rule-based scheduler.' };
};
