// Pure task (item) operations. Every function returns new data.
import { addDays, startOfWeek } from './dates.js';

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
const slotFor = (date, slot) => (date && Number.isInteger(slot) ? slot : null);

// A length in whole hours: at least 1, at most MAX_HOURS, never past midnight.
export const clampHours = (hours, slot) => {
  const max = Number.isInteger(slot) ? Math.min(MAX_HOURS, 24 - slot) : MAX_HOURS;
  const n = Math.round(Number(hours)) || 1;
  return Math.min(Math.max(n, 1), max);
};
export const itemHours = (item) => clampHours(item.hours, item.slot);
export const endHour = (item) => item.slot + itemHours(item);

export const newItem = (fields, now, id) => ({
  id,
  title: String(fields.title ?? '').trim(),
  date: fields.date ?? null,
  slot: slotFor(fields.date, fields.slot),
  hours: clampHours(fields.hours, slotFor(fields.date, fields.slot)),
  category: normalizeCategory(fields.category),
  notes: fields.notes ?? '',
  status: 'open',
  doneAt: null,
  defers: [],
  sample: Boolean(fields.sample),
  createdAt: now,
  updatedAt: now,
});

export const moveItem = (item, { date, slot }, now) => {
  const next = slotFor(date, slot);
  return { ...item, date: date ?? null, slot: next, hours: clampHours(item.hours, next), updatedAt: now };
};

export const toggleDone = (item, now) => (item.status === 'done'
  ? { ...item, status: 'open', doneAt: null, updatedAt: now }
  : { ...item, status: 'done', doneAt: now, updatedAt: now });

export const deferItem = (item, { reason, toDate, toSlot = null }, now) => ({
  ...moveItem(item, { date: toDate, slot: toSlot }, now),
  status: 'open',
  doneAt: null,
  defers: [...(item.defers ?? []), {
    at: now,
    fromDate: item.date,
    fromSlot: item.slot,
    toDate: toDate ?? null,
    reason: String(reason ?? '').trim() || 'No reason given',
  }],
});

export const editItem = (item, patch, now) => {
  const date = 'date' in patch ? patch.date : item.date;
  const slot = slotFor(date, 'slot' in patch ? patch.slot : item.slot);
  return {
    ...item,
    ...patch,
    title: String(patch.title ?? item.title).trim(),
    category: normalizeCategory(patch.category ?? item.category),
    date: date ?? null,
    slot,
    hours: clampHours('hours' in patch ? patch.hours : item.hours, slot),
    updatedAt: now,
  };
};

const slotOrder = (i) => (Number.isInteger(i.slot) ? i.slot : -1);
export const compareItems = (a, b) =>
  slotOrder(a) - slotOrder(b) || String(a.createdAt).localeCompare(String(b.createdAt));

export const itemsOn = (items, key) => items.filter((i) => i.date === key).sort(compareItems);
export const inboxItems = (items) => items.filter((i) => !i.date && i.status === 'open').sort(compareItems);
export const overdueItems = (items, today) => items
  .filter((i) => i.date && i.date < today && i.status === 'open')
  .sort((a, b) => a.date.localeCompare(b.date) || compareItems(a, b));

export const groupBySlot = (items) => items.reduce((acc, i) => {
  const k = Number.isInteger(i.slot) ? String(i.slot) : 'anytime';
  return { ...acc, [k]: [...(acc[k] ?? []), i] };
}, {});

// Every hour row the day needs, contiguous so long tasks can span rows.
export const slotsFor = (items, { from, to } = DAY_HOURS) => {
  const timed = items.filter((i) => Number.isInteger(i.slot));
  const first = Math.min(from, ...timed.map((i) => i.slot));
  const last = Math.max(to, ...timed.map((i) => endHour(i) - 1));
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
};

export const parseZone = ({ drop, date, slot }) => ({
  kind: drop,
  date: date || null,
  slot: slot === '' || slot === undefined ? null : Number(slot),
});

export const placementFor = (item, zone) => {
  if (zone.kind === 'inbox') return { date: null, slot: null };
  if (zone.kind === 'slot') return { date: zone.date, slot: zone.slot };
  return { date: zone.date, slot: item.slot ?? null };
};

export const deferTargets = (item, today) => {
  const base = item.date && item.date > today ? item.date : today;
  return { nextDay: addDays(base, 1), nextWeek: addDays(startOfWeek(base), 7) };
};
