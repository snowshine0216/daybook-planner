// Pure task completion summary operations and completion-date queries (R2/R3).
import { validDate } from './dates-check.js';

/** @typedef {{ accomplished: string, unfinished: string, updatedAt: string }} CompletionSummary */
/** @typedef {{ id: string, title?: string, status?: string, date?: string | null, doneAt?: string | null, completion?: CompletionSummary | null }} TaskLike */

/** @param {unknown} s */
const clean = (s) => String(s ?? '').trim();

/** @param {TaskLike | null | undefined} item @returns {boolean} */
export const hasCompletion = (item) => Boolean(
  item?.completion && (clean(item.completion.accomplished) || clean(item.completion.unfinished)),
);

/** @param {TaskLike} item @param {{ accomplished?: string, unfinished?: string }} fields @param {string} now */
export const setCompletion = (item, { accomplished = '', unfinished = '' }, now) => {
  const acc = clean(accomplished);
  const unf = clean(unfinished);
  const completion = acc || unf ? { accomplished: acc, unfinished: unf, updatedAt: now } : null;
  return { ...item, completion, updatedAt: now };
};

/** @param {TaskLike} item @param {string} now */
export const clearCompletion = (item, now) => ({ ...item, completion: null, updatedAt: now });

/** @param {string} iso @returns {string | null} */
const isoToUtcDate = (iso) => {
  const d = String(iso ?? '').slice(0, 10);
  return validDate(d) ? d : null;
};

/**
 * Resolve completion date (preferring doneAt via explicit local-date mapper; falling back to scheduled date).
 * @param {TaskLike} item
 * @param {(iso: string) => string | null} [toLocalDate]
 * @returns {{ date: string | null, fallback: boolean }}
 */
export const completionDateOf = (item, toLocalDate = isoToUtcDate) => {
  if (item?.doneAt) {
    const d = toLocalDate(item.doneAt);
    if (d && validDate(d)) return { date: d, fallback: false };
  }
  if (item?.date && validDate(item.date)) return { date: item.date, fallback: true };
  return { date: null, fallback: false };
};

/**
 * List completed tasks with summaries whose completion date falls in range.start..range.end.
 * @param {readonly TaskLike[]} items
 * @param {{ start: string, end: string }} range
 * @param {(iso: string) => string | null} [toLocalDate]
 * @returns {Array<{ item: TaskLike, completedDate: string, fallback: boolean }>}
 */
export const completedSummariesIn = (items, range, toLocalDate = isoToUtcDate) => (items ?? [])
  .filter((i) => i.status === 'done' && hasCompletion(i))
  .map((item) => ({ item, ...completionDateOf(item, toLocalDate) }))
  .filter((x) => Boolean(x.date && x.date >= range.start && x.date <= range.end))
  .map((x) => ({ item: x.item, completedDate: /** @type {string} */ (x.date), fallback: x.fallback }))
  .sort((a, b) => a.completedDate.localeCompare(b.completedDate) || String(a.item.doneAt ?? '').localeCompare(String(b.item.doneAt ?? '')));
