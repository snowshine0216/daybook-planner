// Free time (pure). Weekly template per day (0 = Sunday), per-date overrides, and this week's unsaved edits.
// The saved record lives in the `availability` collection as {id: 'availability', byDay, overrides}.
import { windowsFor } from './availability.js';

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const dow = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

export const templateByDay = (t) => (t.byDay ? { ...t.byDay }
  : Object.fromEntries(DAYS.map((d) => [d, [0, 6].includes(d) ? t.weekend ?? [] : t.weekday ?? []])));

const hoursIn = (windows) => windows.flatMap(([a, b]) => Array.from({ length: b - a }, (_, i) => a + i));
const toWindows = (hours) => [...hours].sort((a, b) => a - b).reduce((acc, h) => {
  const last = acc.at(-1);
  return last && last[1] === h ? [...acc.slice(0, -1), [last[0], h + 1]] : [...acc, [h, h + 1]];
}, []);

export const toggleFreeHour = (windows, hour) => {
  const hours = new Set(hoursIn(windows));
  return toWindows(hours.has(hour) ? [...hours].filter((h) => h !== hour) : [...hours, hour]);
};

export const freeHoursOn = (input, date) => hoursIn(windowsFor(input, date));

export const availabilityOf = (records, fallback) => {
  const r = (records ?? []).find((x) => x.id === 'availability');
  return { byDay: templateByDay(r?.byDay ? r : fallback), overrides: { ...(r?.overrides ?? {}) }, edits: {} };
};

export const freeOverrides = (free) => ({ ...free.overrides, ...free.edits });

const windowsOn = (free, date) => free.edits[date] ?? windowsFor({ availability: { byDay: free.byDay }, overrides: free.overrides }, date);
export const editFree = (free, date, hour) => ({ ...free, edits: { ...free.edits, [date]: toggleFreeHour(windowsOn(free, date), hour) } });

export const keepForWeek = (free) => ({ id: 'availability', byDay: free.byDay, overrides: freeOverrides(free) });

export const saveAsTemplate = (free) => {
  const dates = Object.keys(free.edits);
  return { id: 'availability',
    byDay: { ...free.byDay, ...Object.fromEntries(dates.map((d) => [dow(d), free.edits[d]])) },
    overrides: Object.fromEntries(Object.entries(free.overrides).filter(([d]) => !dates.includes(d))) };
};

// "Max hours a day" is kept as {id: 'daily-cap', hours} next to the free-time template (T7 grade S4), so Goals and
// Plan use the same cap after a reload. null = never set.
export const CAP_ID = 'daily-cap';
export const capOf = (records) => (records ?? []).find((x) => x.id === CAP_ID)?.hours ?? null;
