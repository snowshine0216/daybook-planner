// Rule-based fallback scheduler (pure, D1). Earliest deadline first, prerequisites first, pins kept as placed,
// at most one session per day per pass (spreads work), exact shortfall reported when time runs out.
import { freeHours, horizonDates, hoursOf } from './availability.js';

const pad = (n) => String(n).padStart(2, '0');
const at = (date, hour) => `${date}T${pad(hour)}`;
const cell = (date, h) => `${date}@${h}`;
const sumHours = (blocks) => blocks.reduce((a, b) => a + b.hours, 0);

const add = (state, b) => ({
  blocks: [...state.blocks, b],
  taken: new Set([...state.taken, ...hoursOf(b).map((h) => cell(b.date, h))]),
  load: { ...state.load, [b.date]: (state.load[b.date] ?? 0) + b.hours },
});

const initial = (pins) => pins.reduce(add, { blocks: [], taken: new Set(), load: {} });

// Deadline order, then move each pursuit after its prerequisite.
export const pursuitOrder = (pursuits) => {
  const byDeadline = [...pursuits].sort((a, b) => a.deadline.localeCompare(b.deadline) || a.id.localeCompare(b.id));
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

const runs = (hours) => hours.reduce((acc, h) => {
  const last = acc.at(-1);
  return last && last.at(-1) === h - 1 ? [...acc.slice(0, -1), [...last, h]] : [...acc, [h]];
}, []);

const placeSession = (input, state, p, date, remaining) => {
  const want = Math.min(p.maxSession ?? 12, remaining, input.dailyCapHours - (state.load[date] ?? 0));
  const min = p.minSession ?? 1;
  if (want < min) return null;
  const earliest = earliestFor(state, p);
  const free = freeHours(input, date).filter((h) => !state.taken.has(cell(date, h)) && (!earliest || at(date, h) >= earliest));
  const run = runs(free).find((r) => r.length >= min);
  return run ? { pursuitId: p.id, date, slot: run[0], hours: Math.min(want, run.length) } : null;
};

const pass = (input, start, p, dates) => dates.reduce((acc, date) => {
  if (acc.remaining <= 0) return acc;
  const b = placeSession(input, acc.state, p, date, acc.remaining);
  return b ? { state: add(acc.state, b), remaining: acc.remaining - b.hours } : acc;
}, start);

const fill = (input, acc, p, dates) => {
  const next = pass(input, acc, p, dates);
  return next.remaining === 0 || next.remaining === acc.remaining ? next : fill(input, next, p, dates);
};

const schedulePursuit = (input) => (acc, p) => {
  const dates = horizonDates(input).filter((d) => d <= p.deadline);
  const pinned = sumHours(acc.state.blocks.filter((b) => b.pursuitId === p.id));
  const done = fill(input, { state: acc.state, remaining: Math.max(p.effortHours - pinned, 0) }, p, dates);
  const short = done.remaining > 0 ? [{ pursuitId: p.id, hours: done.remaining, reason: 'not enough free time before the deadline' }] : [];
  return { state: done.state, unscheduled: [...acc.unscheduled, ...short] };
};

export const greedySchedule = (input) => {
  const pins = (input.pins ?? []).map((b) => ({ ...b }));
  const out = pursuitOrder(input.pursuits).reduce(schedulePursuit(input), { state: initial(pins), unscheduled: [] });
  const blocks = [...out.state.blocks].sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot);
  return { blocks, unscheduled: out.unscheduled, notes: 'Placed by the rule-based scheduler.' };
};
