// Free time (pure). Template: {weekday, weekend} or {byDay: {0..6: windows}, ranges?}. Windows are [fromH, toH) or ["HH:MM", "HH:MM").
// Precedence: single-date overrides[date] → last matching range in ranges[] → default weekly template.
import { addDays } from './dates.js';
import { DAY_MINUTES, parseClock, itemStartMin, itemEndMin } from './time.js';

/** @typedef {import('./schedule-types.js').FreeWindow} FreeWindow */
/** @typedef {import('./schedule-types.js').MinuteWindow} MinuteWindow */
/** @typedef {import('./schedule-types.js').ScheduleInput} ScheduleInput */
/** @typedef {import('./schedule-types.js').BusyBlock} BusyBlock */

/** @param {string} date @returns {number} */
const dow = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

/** @param {unknown} w @returns {MinuteWindow | null} */
export const windowToMin = (w) => {
  if (!Array.isArray(w) || w.length !== 2) return null;
  if (typeof w[0] === 'number' && typeof w[1] === 'number') {
    const [a, b] = [Math.round(w[0] * 60), Math.round(w[1] * 60)];
    return a >= 0 && b <= DAY_MINUTES && a < b ? [a, b] : null;
  }
  const [a, b] = [parseClock(w[0]), parseClock(w[1])];
  return a !== null && b !== null && a < b ? [a, b] : null;
};

/** @param {MinuteWindow[]} list @returns {MinuteWindow[]} */
export const mergeMinuteWindows = (list) => [...list].sort((a, b) => a[0] - b[0] || a[1] - b[1]).reduce((/** @type {MinuteWindow[]} */ acc, w) => {
  const last = acc.at(-1);
  return last && w[0] <= last[1] ? [...acc.slice(0, -1), [last[0], Math.max(last[1], w[1])]] : [...acc, w];
}, []);

/** @param {Partial<ScheduleInput>} input @param {string} date */
const rangeMatch = (input, date) => {
  const ranges = input.ranges ?? input.availability?.ranges ?? [];
  return [...ranges].reverse().find((r) => r?.from && r?.to && r.from <= date && date <= r.to) ?? null;
};

/** @param {Partial<ScheduleInput>} input @param {string} date @returns {FreeWindow[]} */
export const windowsFor = (input, date) => {
  if (input.overrides && Object.hasOwn(input.overrides, date)) return input.overrides[date];
  const hit = rangeMatch(input, date);
  if (hit?.byDay) return hit.byDay[dow(date)] ?? [];
  const t = input.availability ?? {};
  if (t.byDay) return t.byDay[dow(date)] ?? [];
  return [0, 6].includes(dow(date)) ? t.weekend ?? [] : t.weekday ?? [];
};

/** @param {Partial<ScheduleInput>} input @param {string} date @returns {MinuteWindow[]} */
export const windowMinutesFor = (input, date) => mergeMinuteWindows(
  /** @type {MinuteWindow[]} */ (windowsFor(input, date).map(windowToMin).filter(Boolean)),
);

/** @param {{ slot: number, hours: number }} b @returns {number[]} */
export const hoursOf = (b) => Array.from({ length: b.hours }, (_, i) => b.slot + i);

/** @param {any} b @returns {MinuteWindow | null} */
const blockBounds = (b) => {
  const start = Number.isInteger(b.startMin) ? b.startMin : Number.isInteger(b.slot) ? b.slot * 60 : null;
  const dur = Number.isInteger(b.durationMin) ? b.durationMin : Number.isInteger(b.minutes) ? b.minutes : Math.round((Number(b.hours) || 0) * 60);
  return start === null || dur <= 0 ? null : [start, start + dur];
};

/** @param {FreeWindow[]} windows @param {any} b @returns {boolean} */
export const inWindows = (windows, b) => {
  const bounds = blockBounds(b);
  if (!bounds) return false;
  const merged = mergeMinuteWindows(/** @type {MinuteWindow[]} */ (windows.map(windowToMin).filter(Boolean)));
  return merged.some(([a, z]) => bounds[0] >= a && bounds[1] <= z);
};

/** @param {Pick<ScheduleInput, 'start' | 'days'>} input @returns {string[]} */
export const horizonDates = (input) => Array.from({ length: input.days }, (_, i) => addDays(input.start, i));
/** @param {Pick<ScheduleInput, 'start' | 'days'>} input @returns {string} */
export const lastDate = (input) => addDays(input.start, input.days - 1);

/** @param {BusyBlock[]} busy @param {number} start @param {number} end @returns {boolean} */
const busyOverlap = (busy, start, end) => busy.some((e) => {
  const [a, z] = [itemStartMin(e), itemEndMin(e)];
  return a !== null && z !== null && start < z && a < end;
});

/** @param {Partial<ScheduleInput>} input @param {string} date @param {number} [step] @returns {number[]} */
export const freeSlots = (input, date, step = 15) => {
  const busy = (input.busy ?? []).filter((b) => b.date === date);
  return windowMinutesFor(input, date).flatMap(([from, to]) => {
    const first = Math.ceil(from / step) * step;
    const n = Math.max(0, Math.floor((to - first) / step));
    return Array.from({ length: n }, (_, i) => first + i * step);
  }).filter((m) => !busyOverlap(busy, m, m + step));
};

/** @param {Partial<ScheduleInput>} input @param {string} date @returns {number[]} */
export const freeHours = (input, date) => {
  const busy = (input.busy ?? []).filter((b) => b.date === date);
  return windowMinutesFor(input, date).flatMap(([from, to]) => {
    const a = Math.ceil(from / 60);
    const z = Math.floor(to / 60);
    return Array.from({ length: Math.max(0, z - a) }, (_, i) => a + i);
  }).filter((h) => !busyOverlap(busy, h * 60, (h + 1) * 60));
};
