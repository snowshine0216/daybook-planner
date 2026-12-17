// Scheduler input checks (pure). Greedy and the validator refuse bad input instead of crashing or blaming the LLM.
import { validDate } from './dates-check.js';
import { parseClock, SNAP_MIN } from './time.js';
import { blockShapeValid, busyShapeValid, blockStartMin, blockDurationMin, isRecurringPursuit } from './schedule-blocks.js';

/** @typedef {import('./schedule-types.js').ScheduleViolation} ScheduleViolation */
/** @typedef {import('./schedule-types.js').Pursuit} Pursuit */
/** @typedef {import('./schedule-types.js').ScheduleBlock} ScheduleBlock */

export { validDate };
/** @param {unknown} n @param {number} lo @param {number} hi @returns {n is number} */
const int = (n, lo, hi) => Number.isInteger(n) && /** @type {number} */ (n) >= lo && /** @type {number} */ (n) <= hi;
/** @param {string} message @returns {ScheduleViolation} */
const err = (message) => ({ code: 'input', message, pin: false });

/** @param {unknown} w @returns {boolean} */
const windowOk = (w) => {
  if (!Array.isArray(w) || w.length !== 2) return false;
  if (typeof w[0] === 'number' && typeof w[1] === 'number') return int(w[0], 0, 23) && int(w[1], 1, 24) && w[0] < w[1];
  if (typeof w[0] === 'string' && typeof w[1] === 'string') {
    const [a, b] = [parseClock(w[0]), parseClock(w[1])];
    return a !== null && b !== null && a < b;
  }
  return false;
};
/** @param {unknown} ws @returns {boolean} */
const windowsOk = (ws) => Array.isArray(ws) && ws.every(windowOk);

/** @param {any} r @returns {boolean} */
const rangeOk = (r) => validDate(r?.from) && validDate(r?.to) && r.from <= r.to
  && Boolean(r?.byDay) && typeof r.byDay === 'object' && Object.values(r.byDay).every(windowsOk);

/** @param {any} input @returns {ScheduleViolation[]} */
const availabilityErrors = (input) => {
  const t = input.availability ?? {};
  const lists = t.byDay ? Object.values(t.byDay) : [t.weekday ?? [], t.weekend ?? []];
  const bad = lists.some((ws) => !windowsOk(ws)) ? [err('free-time windows must be whole hours [from, to) or ["HH:MM", "HH:MM"]')] : [];
  const ranges = input.ranges ?? t.ranges ?? [];
  const badRange = Array.isArray(ranges) && ranges.every(rangeOk) ? [] : [err('a free-time date range is malformed')];
  const overrides = Object.entries(input.overrides ?? {});
  const badOv = overrides.filter(([d, ws]) => !validDate(d) || !windowsOk(ws)).map(([d]) => err(`override ${d} is malformed`));
  return [...bad, ...badRange, ...badOv];
};

/** @param {any} p @returns {ScheduleViolation[]} */
const recurringErrors = (p) => {
  const sm = p.sessionMinutes;
  const okMin = int(sm, SNAP_MIN, 720) && sm % SNAP_MIN === 0;
  const datesOk = p.cadence === 'weekly'
    ? int(p.timesPerWeek, 1, 7) && Array.isArray(p.allowedDates) && p.allowedDates.every(validDate)
    : Array.isArray(p.requiredDates) && p.requiredDates.every(validDate);
  return [
    ...(typeof p?.id === 'string' && p.id ? [] : [err('a pursuit has no id')]),
    ...(okMin ? [] : [err(`${p?.id}: recurring sessionMinutes must be 15-720 in 15-min steps`)]),
    ...(datesOk ? [] : [err(`${p?.id}: recurring dates or weekly count is malformed`)]),
    ...(p.deadline && !validDate(p.deadline) ? [err(`${p?.id}: deadline must be a real date`)] : []),
  ];
};

/** @param {any} p @returns {ScheduleViolation[]} */
const pursuitErrors = (p) => (isRecurringPursuit(p) ? recurringErrors(p) : [
  ...(typeof p?.id === 'string' && p.id ? [] : [err('a pursuit has no id')]),
  ...(int(p?.effortHours, 1, 1000) ? [] : [err(`${p?.id}: effort must be whole hours (1-1000)`)]),
  ...(validDate(p?.deadline) ? [] : [err(`${p?.id}: deadline must be a real date`)]),
  ...(int(p?.minSession ?? 1, 1, 12) && int(p?.maxSession ?? 12, 1, 12) && (p?.minSession ?? 1) <= (p?.maxSession ?? 12)
    ? [] : [err(`${p?.id}: sessions must be 1-12h with min ≤ max`)]),
]);

/** @param {Record<string, Pursuit>} byId @param {Pursuit} p @returns {boolean} */
const inCycle = (byId, p) => {
  /** @param {string | undefined} id @param {string[]} seen @returns {boolean} */
  const walk = (id, seen) => (!id || !byId[id] ? false : seen.includes(id) ? true : walk(byId[id].after, [...seen, id]));
  return walk(p.after, [p.id]);
};

/** @param {Pursuit[]} pursuits @returns {ScheduleViolation[]} */
const prerequisiteErrors = (pursuits) => {
  const byId = Object.fromEntries(pursuits.map((p) => [p.id, p]));
  return pursuits.filter((p) => p.after).flatMap((p) => {
    if (!p.after || !byId[p.after] || p.after === p.id) return [err(`${p.id}: prerequisite ${p.after} is not another pursuit`)];
    return inCycle(byId, p) ? [err(`${p.id}: prerequisites form a cycle`)] : [];
  });
};

/** @param {any} pursuits @returns {ScheduleViolation[]} */
const pursuitsErrors = (pursuits) => {
  if (!Array.isArray(pursuits)) return [err('pursuits must be a list')];
  const ids = pursuits.map((p) => p?.id);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => err(`duplicate pursuit id ${id}`));
  const own = pursuits.flatMap(pursuitErrors);
  return [...dup, ...own, ...(own.length ? [] : prerequisiteErrors(pursuits))];
};

/** @param {any} busy @returns {ScheduleViolation[]} */
const busyErrors = (busy = []) => (Array.isArray(busy) && busy.every(busyShapeValid) ? [] : [err('busy events must be a list of {date, slot, hours}')]);

/** @param {any} pins @param {any} pursuits @returns {ScheduleViolation[]} */
const pinsErrors = (pins = [], pursuits = []) => {
  if (!Array.isArray(pins)) return [err('pins must be a list')];
  const ids = new Set((Array.isArray(pursuits) ? pursuits : []).map((p) => p?.id));
  const keys = pins.map((b) => JSON.stringify([b?.pursuitId, b?.date, blockStartMin(b), blockDurationMin(b)]));
  return [
    ...pins.filter((b) => !blockShapeValid(b)).map(() => err('a pinned block is malformed')),
    ...pins.filter((b) => blockShapeValid(b) && !ids.has(b.pursuitId)).map((b) => err(`a pinned block belongs to unknown pursuit ${b.pursuitId}`)),
    ...keys.filter((k, i) => keys.indexOf(k) !== i).map(() => err('the same block is pinned twice')),
  ];
};

/** @param {any} planned @returns {ScheduleViolation[]} */
const plannedErrors = (planned) => {
  if (planned === undefined) return [];
  if (!planned || typeof planned !== 'object' || Array.isArray(planned)) return [err('planned must be {date: hours}')];
  return Object.entries(planned).filter(([d, h]) => !validDate(d) || !(typeof h === 'number' && Number.isFinite(h) && h >= 0 && h <= 24 && Math.round(h * 60) % SNAP_MIN === 0))
    .map(([d]) => err(`planned hours for ${d} must be a real date and valid hours (0-24)`));
};

/** @param {any} input @returns {ScheduleViolation[]} */
export const inputErrors = (input) => [
  ...(validDate(input?.start) ? [] : [err('start must be a real date')]),
  ...(int(input?.days, 1, 62) ? [] : [err('days must be 1-62')]),
  ...(int(input?.dailyCapHours, 1, 24) ? [] : [err('daily cap must be whole hours (1-24)')]),
  ...availabilityErrors(input ?? {}),
  ...busyErrors(input?.busy),
  ...pursuitsErrors(input?.pursuits),
  ...pinsErrors(input?.pins, input?.pursuits),
  ...plannedErrors(input?.planned),
];
