// Pure nested-shape validation at the persistence boundary.
import { validDate } from '../js/lib/dates-check.js';
import { windowToMin } from '../js/lib/availability.js';

/** @param {any} value */
const record = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
/** @param {any} value */
const windows = (value) => Array.isArray(value) && value.every((w) => windowToMin(w) !== null);
/** @param {any} value */
const byDay = (value) => record(value) && Object.entries(value).every(([k, w]) => /^[0-6]$/.test(k) && windows(w));
/** @param {any} value */
const overrides = (value) => record(value) && Object.entries(value).every(([k, w]) => validDate(k) && windows(w));
/** @param {any} value */
const range = (value) => record(value) && validDate(value.from) && validDate(value.to) && value.from <= value.to && byDay(value.byDay);

/** @param {Record<string, any>} doc @returns {string | null} */
export const availabilityError = (doc) => {
  if (doc.byDay !== undefined && !byDay(doc.byDay)) return 'availability byDay needs weekday keys and window lists';
  if (['weekday', 'weekend'].some((k) => doc[k] !== undefined && !windows(doc[k]))) return 'availability needs window lists';
  if (doc.overrides !== undefined && !overrides(doc.overrides)) return 'availability overrides need dates and window lists';
  if (doc.ranges !== undefined && (!Array.isArray(doc.ranges) || !doc.ranges.every(range))) return 'availability ranges need ordered dates and byDay windows';
  return null;
};

/** @param {Record<string, any>} doc @returns {string | null} */
export const recurrenceError = (doc) => {
  const r = doc.rule;
  if (!record(r) || !['daily', 'weekdays', 'weekly', 'days'].includes(r.cadence)) return 'recurrence rule needs a supported cadence';
  if (r.days !== undefined && (!Array.isArray(r.days) || !r.days.every((/** @type {any} */ d) => Number.isInteger(d) && d >= 0 && d <= 6))) return 'recurrence rule days must be weekdays 0-6';
  if (r.cadence === 'days' && !Array.isArray(r.days)) return 'recurrence rule days must be a list';
  if (r.endDate !== undefined && (!validDate(r.endDate) || (doc.startDate && r.endDate < doc.startDate))) return 'recurrence rule endDate must follow startDate';
  if (doc.exceptions !== undefined && (!Array.isArray(doc.exceptions) || !doc.exceptions.every(validDate))) return 'recurrence exceptions must be dates';
  return null;
};
