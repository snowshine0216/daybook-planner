// Free time (pure). Weekly template per day (0 = Sunday), date-range rules, per-date overrides, and unsaved edits.
// Saved in `availability` collection as {id: 'availability', byDay, ranges?, overrides}.
import { windowsFor, windowToMin, mergeMinuteWindows } from './availability.js';
import { formatMin, parseClock } from './time.js';

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const dow = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

export const templateByDay = (t) => (t.byDay ? { ...t.byDay }
  : Object.fromEntries(DAYS.map((d) => [d, [0, 6].includes(d) ? t.weekend ?? [] : t.weekday ?? []])));

const toMins = (windows) => mergeMinuteWindows((windows ?? []).map(windowToMin).filter(Boolean));
const hoursIn = (windows) => toMins(windows).flatMap(([a, b]) => {
  const [s, e] = [Math.ceil(a / 60), Math.floor(b / 60)];
  return Array.from({ length: Math.max(0, e - s) }, (_, i) => s + i);
});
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
  return {
    byDay: templateByDay(r?.byDay ? r : fallback),
    ranges: Array.isArray(r?.ranges) ? r.ranges : [],
    overrides: { ...(r?.overrides ?? {}) },
    edits: {},
    customized: Boolean(r?.byDay || (Array.isArray(r?.ranges) && r.ranges.length)),
  };
};

export const freeOverrides = (free) => ({ ...free.overrides, ...free.edits });

const windowsOn = (free, date) => free.edits[date]
  ?? windowsFor({ availability: { byDay: free.byDay, ranges: free.ranges }, overrides: free.overrides }, date);
export const editFree = (free, date, hour) => ({ ...free, edits: { ...free.edits, [date]: toggleFreeHour(windowsOn(free, date), hour) } });

export const keepForWeek = (free) => ({ id: 'availability', byDay: free.byDay, ranges: free.ranges ?? [], overrides: freeOverrides(free) });

export const saveAsTemplate = (free) => {
  const dates = Object.keys(free.edits);
  return {
    id: 'availability',
    byDay: { ...free.byDay, ...Object.fromEntries(dates.map((d) => [dow(d), free.edits[d]])) },
    ranges: free.ranges ?? [],
    overrides: Object.fromEntries(Object.entries(free.overrides).filter(([d]) => !dates.includes(d))),
  };
};

export const formatWindows = (windows) => {
  const mins = toMins(windows);
  return mins.length ? mins.map(([a, b]) => `${formatMin(a)}–${formatMin(b)}`).join(', ') : 'None';
};

const parseOneWindow = (chunk) => {
  const parts = chunk.trim().split(/\s*[-–—]\s*/);
  if (parts.length !== 2) return null;
  const [a, b] = parts.map(parseClock);
  return a !== null && b !== null && a < b ? [a, b] : null;
};

export const parseWindowsText = (text) => {
  const raw = String(text ?? '').trim();
  if (!raw || /^(none|off|—|-)$/i.test(raw)) return { ok: true, windows: [] };
  const parts = raw.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
  const parsed = parts.map(parseOneWindow);
  if (parsed.some((p) => !p)) return { ok: false, windows: [], error: 'Use HH:MM–HH:MM ranges separated by commas (e.g. 09:00-12:00, 19:00-22:00).' };
  return { ok: true, windows: mergeMinuteWindows(parsed).map(([a, b]) => [formatMin(a), formatMin(b)]) };
};

export const saveFreeScope = (free, { scope, byDay, from, to, label, id }) => {
  const base = { id: 'availability', byDay: free.byDay, ranges: free.ranges ?? [], overrides: free.overrides ?? {} };
  if (scope === 'default') return { ...base, byDay };
  const entry = { id, label: String(label ?? '').trim() || `${from}–${to}`, from, to, byDay };
  const next = base.ranges.some((r) => r.id === id) ? base.ranges.map((r) => (r.id === id ? entry : r)) : [...base.ranges, entry];
  return { ...base, ranges: next };
};

export const removeFreeRange = (free, id) => ({
  id: 'availability',
  byDay: free.byDay,
  ranges: (free.ranges ?? []).filter((r) => r.id !== id),
  overrides: free.overrides ?? {},
});

export const summarizeFreeTime = (free, today = '') => {
  const active = today ? [...(free.ranges ?? [])].reverse().find((r) => r.from <= today && today <= r.to) : null;
  const map = active?.byDay ?? free.byDay;
  const wd = formatWindows(map[1]);
  const we = formatWindows(map[6]);
  const tag = active ? ` (${active.label}: ${active.from}–${active.to})` : free.customized ? '' : ' (default)';
  return `Mon–Fri ${wd} · Sat–Sun ${we}${tag}`;
};

export const CAP_ID = 'daily-cap';
export const capOf = (records) => (records ?? []).find((x) => x.id === CAP_ID)?.hours ?? null;
