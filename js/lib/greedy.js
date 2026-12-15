// Rule-based fallback scheduler (pure, D1). Pins kept as placed, prerequisites first, one session per day per pass
// (spreads work). Tries pursuit orders × best-fit / first-fit windows and keeps the plan with the least shortfall.
import { freeHours, horizonDates, hoursOf } from './availability.js';
import { inputErrors } from './schedule-input.js';

const pad = (n) => String(n).padStart(2, '0');
const at = (date, hour) => `${date}T${pad(hour)}`;
const cell = (date, h) => `${date}@${h}`;
const sumHours = (blocks) => blocks.reduce((a, b) => a + b.hours, 0);

const add = (state, b) => ({
  blocks: [...state.blocks, b],
  taken: new Set([...state.taken, ...hoursOf(b).map((h) => cell(b.date, h))]),
  load: { ...state.load, [b.date]: (state.load[b.date] ?? 0) + b.hours },
});

const initial = (pins, planned = {}) => pins.reduce(add, { blocks: [], taken: new Set(), load: { ...planned } });

const BY_DEADLINE = (a, b) => a.deadline.localeCompare(b.deadline) || a.id.localeCompare(b.id);
const LONGEST_SESSION = (a, b) => (b.minSession ?? 1) - (a.minSession ?? 1) || BY_DEADLINE(a, b);
const ORDERS = [BY_DEADLINE, LONGEST_SESSION];

// Sorted order, then move each pursuit after its prerequisite.
export const pursuitOrder = (pursuits, compare = BY_DEADLINE) => {
  const byDeadline = [...pursuits].sort(compare);
  const step = (done, rest) => {
    if (!rest.length) return done;
    const next = rest.find((p) => !p.after || done.some((d) => d.id === p.after) || !rest.some((r) => r.id === p.after)) ?? rest[0];
    return step([...done, next], rest.filter((p) => p !== next));
  };
  return step([], byDeadline);
};

const earliestFor = (state, p) => {
  if (!p.after) return null;
  return state.blocks.filter((b) => b.pursuitId === p.after).map((b) => at(b.date, b.slot + b.hours)).sort().at(-1) ?? null;
};

// A prerequisite must end before the first pinned block of anything that depends on it.
const pinnedDependent = (input, p) => (input.pins ?? []).filter((b) => input.pursuits.some((q) => q.id === b.pursuitId && q.after === p.id))
  .sort((a, b) => at(a.date, a.slot).localeCompare(at(b.date, b.slot)))[0] ?? null;
const latestFor = (input, p) => { const d = pinnedDependent(input, p); return d ? at(d.date, d.slot) : null; };

const runs = (hours) => hours.reduce((acc, h) => {
  const last = acc.at(-1);
  return last && last.at(-1) === h - 1 ? [...acc.slice(0, -1), [...last, h]] : [...acc, [h]];
}, []);

const placeSession = (input, fit, state, p, date, remaining) => {
  const want = Math.min(p.maxSession ?? 12, remaining, input.dailyCapHours - (state.load[date] ?? 0));
  const min = p.minSession ?? 1;
  if (want < min) return null;
  const [earliest, latest] = [earliestFor(state, p), latestFor(input, p)];
  const free = freeHours(input, date).filter((h) => !state.taken.has(cell(date, h))
    && (!earliest || at(date, h) >= earliest) && (!latest || at(date, h + 1) <= latest));
  const run = fit(runs(free).filter((r) => r.length >= min), want);
  return run ? { pursuitId: p.id, date, slot: run[0], hours: Math.min(want, run.length) } : null;
};

// Smallest run that holds the whole session, else the longest run: keeps long windows for long sessions.
const fit = (r, want) => (r.length >= want ? r.length - want : 100 + want - r.length);
const bestFit = (candidates, want) => candidates.reduce((best, r) => (!best || fit(r, want) < fit(best, want) ? r : best), null);
const firstFit = (candidates) => candidates[0] ?? null;
const STRATEGIES = ORDERS.flatMap((order) => [bestFit, firstFit].map((fitFn) => ({ order, fitFn })));

const pass = (input, fitFn, start, p, dates) => dates.reduce((acc, date) => {
  if (acc.remaining <= 0) return acc;
  const b = placeSession(input, fitFn, acc.state, p, date, acc.remaining);
  return b ? { state: add(acc.state, b), remaining: acc.remaining - b.hours } : acc;
}, start);

const fill = (input, fitFn, acc, p, dates) => {
  const next = pass(input, fitFn, acc, p, dates);
  return next.remaining === 0 || next.remaining === acc.remaining ? next : fill(input, fitFn, next, p, dates);
};

const shortReason = (input, p) => {
  const d = pinnedDependent(input, p);
  return d ? `must finish before your pinned ${d.pursuitId} block on ${d.date} at ${pad(d.slot)}:00`
    : 'the rule-based scheduler could not fit these hours before the deadline (free time, daily cap, session length)';
};

const schedulePursuit = (input, fitFn) => (acc, p) => {
  const dates = horizonDates(input).filter((d) => d <= p.deadline);
  const pinned = sumHours(acc.state.blocks.filter((b) => b.pursuitId === p.id));
  const done = fill(input, fitFn, { state: acc.state, remaining: Math.max(p.effortHours - pinned, 0) }, p, dates);
  const short = done.remaining > 0 ? [{ pursuitId: p.id, hours: done.remaining, reason: shortReason(input, p) }] : [];
  return { state: done.state, unscheduled: [...acc.unscheduled, ...short] };
};

const shortfall = (out) => out.unscheduled.reduce((a, u) => a + u.hours, 0);

const run = (input, pins, { order, fitFn }) => pursuitOrder(input.pursuits, order).reduce(schedulePursuit(input, fitFn), { state: initial(pins, input.planned), unscheduled: [] });

export const greedySchedule = (input, pins = input?.pins ?? []) => {
  const errors = inputErrors({ ...input, pins });
  if (errors.length) return { blocks: [], unscheduled: [], errors, notes: 'Input has errors; nothing was scheduled.' };
  const withPins = { ...input, pins };
  const best = STRATEGIES.map((s) => run(withPins, pins.map((b) => ({ ...b })), s))
    .reduce((a, b) => (shortfall(b) < shortfall(a) ? b : a));
  const blocks = [...best.state.blocks].sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot);
  return { blocks, unscheduled: best.unscheduled, notes: 'Placed by the rule-based scheduler.' };
};
