// Free time (pure). Template: {weekday, weekend} or {byDay: {0..6: windows}} (0 = Sunday). Windows are [from, to) hours.
// Per-date overrides replace the template for that date ([] = unavailable all day).
import { addDays } from './dates.js';

const dow = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

export const windowsFor = (input, date) => {
  if (input.overrides && Object.hasOwn(input.overrides, date)) return input.overrides[date];
  const t = input.availability ?? {};
  if (t.byDay) return t.byDay[dow(date)] ?? [];
  return [0, 6].includes(dow(date)) ? t.weekend ?? [] : t.weekday ?? [];
};

export const hoursOf = (b) => Array.from({ length: b.hours }, (_, i) => b.slot + i);

export const inWindows = (windows, b) => hoursOf(b).every((h) => windows.some(([from, to]) => h >= from && h < to));

export const horizonDates = (input) => Array.from({ length: input.days }, (_, i) => addDays(input.start, i));

export const lastDate = (input) => addDays(input.start, input.days - 1);

// Hours a block could use on a date: inside a window and not busy.
export const freeHours = (input, date) => {
  const busy = new Set((input.busy ?? []).filter((b) => b.date === date).flatMap(hoursOf));
  return windowsFor(input, date).flatMap(([from, to]) => Array.from({ length: to - from }, (_, i) => from + i)).filter((h) => !busy.has(h));
};
