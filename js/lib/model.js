// Pure task (item) operations. Every function returns new data.
import { addDays, startOfWeek } from './dates.js';
import {
  DAY_MINUTES, clampDurationMin, isTimedItem, itemStartMin, itemDurationMin, itemEndMin, minToHours,
} from './time.js';

export const CATEGORIES = Object.freeze([
  { id: 'work', label: 'Work' },
  { id: 'growth', label: 'Growth' },
  { id: 'health', label: 'Health' },
  { id: 'life', label: 'Life' },
]);
export const DEFER_REASONS = Object.freeze([
  'Ran out of time', 'Blocked by someone', 'Low energy', 'Priorities changed', 'Underestimated it',
]);
export const DAY_HOURS = Object.freeze({ from: 6, to: 22 });
export const MAX_HOURS = 12;

const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const normalizeCategory = (c) => (CATEGORY_IDS.includes(c) ? c : 'work');

const startMinFor = (date, startMin, slot) => {
  if (!date) return null;
  if (Number.isInteger(startMin) && startMin >= 0 && startMin < DAY_MINUTES) return startMin;
  return Number.isInteger(slot) && slot >= 0 && slot <= 23 ? slot * 60 : null;
};

const durationFrom = (fields, startMin) => {
  if (Number.isInteger(fields.durationMin)) return clampDurationMin(fields.durationMin, startMin);
  const h = Number(fields.hours);
  if (Number.isFinite(h) && h > 0) return clampDurationMin(Math.round(h * 60), startMin);
  return clampDurationMin(60, startMin);
};

// Whole-hour clamp preserved for callers expecting integer hours (e.g. legacy grids).
export const clampHours = (hours, slot) => {
  const max = Number.isInteger(slot) ? Math.min(MAX_HOURS, 24 - slot) : MAX_HOURS;
  const n = Math.round(Number(hours)) || 1;
  return Math.min(Math.max(n, 1), max);
};
export const itemHours = (item) => minToHours(itemDurationMin(item));
export const endHour = (item) => Math.ceil(itemEndMin(item) / 60);

const timeFields = (startMin, durationMin) => ({
  slot: startMin === null ? null : Math.floor(startMin / 60),
  startMin,
  durationMin,
  hours: minToHours(durationMin),
});

export const newItem = (fields, now, id) => {
  const date = fields.date ?? null;
  const startMin = startMinFor(date, fields.startMin, fields.slot);
  return {
    id, title: String(fields.title ?? '').trim(), date,
    ...timeFields(startMin, durationFrom(fields, startMin)),
    category: normalizeCategory(fields.category), notes: fields.notes ?? '',
    status: 'open', doneAt: null, defers: [], sample: Boolean(fields.sample),
    createdAt: now, updatedAt: now,
  };
};

export const moveItem = (item, { date, slot, startMin }, now) => {
  const nextMin = startMinFor(date, startMin, slot);
  const durationMin = clampDurationMin(itemDurationMin(item), nextMin);
  return {
    ...item,
    date: date ?? null,
    slot: nextMin === null ? null : Math.floor(nextMin / 60),
    startMin: nextMin,
    durationMin,
    hours: minToHours(durationMin),
    updatedAt: now,
  };
};

export const toggleDone = (item, now) => (item.status === 'done'
  ? { ...item, status: 'open', doneAt: null, updatedAt: now }
  : { ...item, status: 'done', doneAt: now, updatedAt: now });

export const deferItem = (item, { reason, toDate, toSlot = null, toStartMin = null }, now) => ({
  ...moveItem(item, { date: toDate, slot: toSlot, startMin: toStartMin }, now),
  status: 'open',
  doneAt: null,
  defers: [...(item.defers ?? []), {
    at: now,
    fromDate: item.date,
    fromSlot: item.slot,
    fromStartMin: itemStartMin(item),
    toDate: toDate ?? null,
    reason: String(reason ?? '').trim() || 'No reason given',
  }],
});

const patchStartMin = (item, patch, date) => {
  if (!date) return null;
  if ('startMin' in patch) return startMinFor(date, patch.startMin, null);
  if ('slot' in patch) return startMinFor(date, null, patch.slot);
  return startMinFor(date, itemStartMin(item), item.slot);
};

const patchDurationMin = (item, patch, startMin) => {
  if ('durationMin' in patch) return clampDurationMin(patch.durationMin, startMin);
  if ('hours' in patch) return durationFrom({ hours: patch.hours }, startMin);
  return clampDurationMin(itemDurationMin(item), startMin);
};

export const editItem = (item, patch, now) => {
  const date = 'date' in patch ? patch.date : item.date;
  const startMin = patchStartMin(item, patch, date);
  const durationMin = patchDurationMin(item, patch, startMin);
  return {
    ...item,
    ...patch,
    title: String(patch.title ?? item.title).trim(),
    category: normalizeCategory(patch.category ?? item.category),
    date: date ?? null,
    slot: startMin === null ? null : Math.floor(startMin / 60),
    startMin,
    durationMin,
    hours: minToHours(durationMin),
    updatedAt: now,
  };
};

const timeOrder = (i) => { const m = itemStartMin(i); return m === null ? -1 : m; };
export const compareItems = (a, b) =>
  timeOrder(a) - timeOrder(b) || String(a.createdAt).localeCompare(String(b.createdAt));

export const itemsOn = (items, key) => items.filter((i) => i.date === key).sort(compareItems);
export const inboxItems = (items) => items.filter((i) => !i.date && i.status === 'open').sort(compareItems);
export const overdueItems = (items, today) => items
  .filter((i) => i.date && i.date < today && i.status === 'open')
  .sort((a, b) => a.date.localeCompare(b.date) || compareItems(a, b));

export const groupBySlot = (items) => items.reduce((acc, i) => {
  const k = isTimedItem(i) ? String(Math.floor(itemStartMin(i) / 60)) : 'anytime';
  return { ...acc, [k]: [...(acc[k] ?? []), i] };
}, {});

// Every hour row the day needs, contiguous so long tasks can span rows.
export const slotsFor = (items, { from, to } = DAY_HOURS) => {
  const timed = items.filter(isTimedItem);
  const first = Math.min(from, ...timed.map((i) => Math.floor(itemStartMin(i) / 60)));
  const last = Math.max(to, ...timed.map((i) => Math.max(0, Math.ceil(itemEndMin(i) / 60) - 1)));
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
};

export const parseZone = ({ drop, date, slot, min }) => {
  const hasMin = min !== '' && min !== undefined && Number.isInteger(Number(min));
  const hasSlot = slot !== '' && slot !== undefined && Number.isInteger(Number(slot));
  const startMin = hasMin ? Number(min) : hasSlot ? Number(slot) * 60 : null;
  return { kind: drop, date: date || null, slot: startMin === null ? null : Math.floor(startMin / 60), startMin };
};

export const placementFor = (item, zone) => {
  if (zone.kind === 'inbox') return { date: null, slot: null, startMin: null };
  if (zone.kind === 'slot') return { date: zone.date, slot: zone.slot, startMin: zone.startMin ?? (zone.slot === null ? null : zone.slot * 60) };
  const startMin = itemStartMin(item);
  return { date: zone.date, slot: startMin === null ? null : Math.floor(startMin / 60), startMin };
};

export const deferTargets = (item, today) => {
  const base = item.date && item.date > today ? item.date : today;
  return { nextDay: addDays(base, 1), nextWeek: addDays(startOfWeek(base), 7) };
};
