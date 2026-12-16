// Pure task duplicate & recurrence rules (V2-4). Materializes rolling instances linked by seriesId + occurrenceDate.
import { addDays, daysBetween } from './dates.js';
import { validDate } from './dates-check.js';
import { newItem, normalizeCategory } from './model.js';
import { itemStartMin, itemDurationMin, clampDurationMin } from './time.js';

export const REPEAT_CADENCES = Object.freeze(['none', 'daily', 'weekdays', 'weekly', 'days']);
const dow = (d) => new Date(`${d}T12:00:00Z`).getUTCDay();

export const duplicateItem = (item, place = {}, now, id) => {
  const date = 'date' in place ? place.date : item.date;
  const startMin = 'startMin' in place ? place.startMin : itemStartMin(item);
  return newItem({
    title: item.title,
    date,
    startMin,
    durationMin: itemDurationMin(item),
    category: item.category,
    notes: item.notes ?? '',
  }, now, id);
};

const normalizeRule = (rule) => {
  const r = rule ?? {};
  const cadence = REPEAT_CADENCES.includes(r.cadence) && r.cadence !== 'none' ? r.cadence : 'daily';
  const days = cadence === 'days'
    ? [...new Set((Array.isArray(r.days) ? r.days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
    : undefined;
  const endDate = validDate(r.endDate) ? r.endDate : null;
  return { cadence, ...(days ? { days } : {}), ...(endDate ? { endDate } : {}) };
};

export const newSeries = (fields, now, id) => {
  const startMin = Number.isInteger(fields.startMin) ? fields.startMin : null;
  return {
    id,
    title: String(fields.title ?? '').trim().slice(0, 200),
    category: normalizeCategory(fields.category),
    notes: String(fields.notes ?? '').slice(0, 4000),
    startMin,
    durationMin: clampDurationMin(fields.durationMin ?? 60, startMin),
    rule: normalizeRule(fields.rule),
    startDate: fields.startDate,
    exceptions: Array.isArray(fields.exceptions) ? [...new Set(fields.exceptions)] : [],
    createdAt: now,
    updatedAt: now,
  };
};

const matches = (series, date) => {
  const { cadence, days } = series.rule;
  const d = dow(date);
  if (cadence === 'daily') return true;
  if (cadence === 'weekdays') return d >= 1 && d <= 5;
  if (cadence === 'weekly') return d === dow(series.startDate);
  return cadence === 'days' && (days ?? []).includes(d);
};

export const expandDates = (series, fromDate, toDate) => {
  const start = series.startDate > fromDate ? series.startDate : fromDate;
  const end = series.rule.endDate && series.rule.endDate < toDate ? series.rule.endDate : toDate;
  if (!validDate(start) || !validDate(end) || start > end) return [];
  const skip = new Set(series.exceptions ?? []);
  const n = Math.min(366, daysBetween(start, end) + 1);
  return Array.from({ length: n }, (_, i) => addDays(start, i)).filter((d) => !skip.has(d) && matches(series, d));
};

const seriesInstance = (series, date, now, id) => ({
  ...newItem({ title: series.title, date, startMin: series.startMin, durationMin: series.durationMin, category: series.category, notes: series.notes }, now, id),
  seriesId: series.id,
  occurrenceDate: date,
});

export const materializeMissing = (seriesList, items, fromDate, toDate, now, makeId) => {
  const existing = new Set(items.filter((i) => i.seriesId).map((i) => `${i.seriesId}|${i.occurrenceDate ?? i.date}`));
  return (seriesList ?? []).flatMap((s) => expandDates(s, fromDate, toDate)
    .filter((d) => !existing.has(`${s.id}|${d}`))
    .map((d) => seriesInstance(s, d, now, makeId('item'))));
};

const pivotOf = (item) => item.occurrenceDate ?? item.date;

export const deleteOneOccurrence = (series, item, now) => ({
  series: { ...series, exceptions: [...new Set([...(series.exceptions ?? []), pivotOf(item)])], updatedAt: now },
  removeId: item.id,
});

export const deleteFutureOccurrences = (series, item, items, now) => {
  const pivot = pivotOf(item);
  const removeIds = items.filter((i) => i.seriesId === series.id && i.status !== 'done' && pivotOf(i) >= pivot).map((i) => i.id);
  if (pivot <= series.startDate) return { series: null, removeSeries: series.id, removeIds };
  return { series: { ...series, rule: { ...series.rule, endDate: addDays(pivot, -1) }, updatedAt: now }, removeSeries: null, removeIds };
};

export const editFutureOccurrences = (series, item, patch, items, toDate, now, makeId) => {
  const pivot = pivotOf(item);
  const removeIds = items.filter((i) => i.seriesId === series.id && i.status !== 'done' && pivotOf(i) >= pivot).map((i) => i.id);
  const kept = items.filter((i) => !removeIds.includes(i.id));
  const nextFields = { ...series, ...patch, startDate: pivot, exceptions: [] };
  if (pivot <= series.startDate) {
    const updated = newSeries(nextFields, now, series.id);
    return { putSeries: [updated], removeIds, createItems: materializeMissing([updated], kept, pivot, toDate, now, makeId) };
  }
  const truncated = { ...series, rule: { ...series.rule, endDate: addDays(pivot, -1) }, updatedAt: now };
  const split = newSeries(nextFields, now, makeId('rec'));
  return { putSeries: [truncated, split], removeIds, createItems: materializeMissing([split], kept, pivot, toDate, now, makeId) };
};
