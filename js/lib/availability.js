// Free time (pure). Template: {weekday, weekend} or {byDay: {0..6: windows}, ranges?}. Windows are [fromH, toH) or ["HH:MM", "HH:MM").
// Precedence: single-date overrides[date] → last matching range in ranges[] → default weekly template.
import { addDays } from './dates.js';
import { DAY_MINUTES, parseClock, itemStartMin, itemEndMin } from './time.js';

const dow = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

export const windowToMin = (w) => {
  if (!Array.isArray(w) || w.length !== 2) return null;
  if (typeof w[0] === 'number' && typeof w[1] === 'number') {
    const [a, b] = [Math.round(w[0] * 60), Math.round(w[1] * 60)];
    return a >= 0 && b <= DAY_MINUTES && a < b ? [a, b] : null;
  }
  const [a, b] = [parseClock(w[0]), parseClock(w[1])];
  return a !== null && b !== null && a < b ? [a, b] : null;
};

export const mergeMinuteWindows = (list) => [...list].sort((a, b) => a[0] - b[0] || a[1] - b[1]).reduce((acc, w) => {
  const last = acc.at(-1);
  return last && w[0] <= last[1] ? [...acc.slice(0, -1), [last[0], Math.max(last[1], w[1])]] : [...acc, w];
}, []);

const rangeMatch = (input, date) => {
  const ranges = input.ranges ?? input.availability?.ranges ?? [];
  return [...ranges].reverse().find((r) => r?.from && r?.to && r.from <= date && date <= r.to) ?? null;
};

export const windowsFor = (input, date) => {
  if (input.overrides && Object.hasOwn(input.overrides, date)) return input.overrides[date];
  const hit = rangeMatch(input, date);
  if (hit?.byDay) return hit.byDay[dow(date)] ?? [];
  const t = input.availability ?? {};
  if (t.byDay) return t.byDay[dow(date)] ?? [];
  return [0, 6].includes(dow(date)) ? t.weekend ?? [] : t.weekday ?? [];
};

export const windowMinutesFor = (input, date) => mergeMinuteWindows(windowsFor(input, date).map(windowToMin).filter(Boolean));

export const hoursOf = (b) => Array.from({ length: b.hours }, (_, i) => b.slot + i);

const blockBounds = (b) => {
  const start = Number.isInteger(b.startMin) ? b.startMin : Number.isInteger(b.slot) ? b.slot * 60 : null;
  const dur = Number.isInteger(b.durationMin) ? b.durationMin : Number.isInteger(b.minutes) ? b.minutes : Math.round((Number(b.hours) || 0) * 60);
  return start === null || dur <= 0 ? null : [start, start + dur];
};

export const inWindows = (windows, b) => {
  const bounds = blockBounds(b);
  if (!bounds) return false;
  const merged = mergeMinuteWindows(windows.map(windowToMin).filter(Boolean));
  return merged.some(([a, z]) => bounds[0] >= a && bounds[1] <= z);
};

export const horizonDates = (input) => Array.from({ length: input.days }, (_, i) => addDays(input.start, i));
export const lastDate = (input) => addDays(input.start, input.days - 1);

const busyOverlap = (busy, start, end) => busy.some((e) => {
  const [a, z] = [itemStartMin(e), itemEndMin(e)];
  return a !== null && start < z && a < end;
});

// 15-min (or `step`) slot starts inside free windows and clear of busy events.
export const freeSlots = (input, date, step = 15) => {
  const busy = (input.busy ?? []).filter((b) => b.date === date);
  return windowMinutesFor(input, date).flatMap(([from, to]) => {
    const first = Math.ceil(from / step) * step;
    const n = Math.max(0, Math.floor((to - first) / step));
    return Array.from({ length: n }, (_, i) => first + i * step);
  }).filter((m) => !busyOverlap(busy, m, m + step));
};

// Whole hours a block could use on a date: inside a window and not busy (legacy helper).
export const freeHours = (input, date) => {
  const busy = (input.busy ?? []).filter((b) => b.date === date);
  return windowMinutesFor(input, date).flatMap(([from, to]) => {
    const a = Math.ceil(from / 60);
    const z = Math.floor(to / 60);
    return Array.from({ length: Math.max(0, z - a) }, (_, i) => a + i);
  }).filter((h) => !busyOverlap(busy, h * 60, (h + 1) * 60));
};
