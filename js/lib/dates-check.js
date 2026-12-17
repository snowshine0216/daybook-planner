// Pure YYYY-MM-DD validator without circular dependencies.
import { addDays } from './dates.js';

/** @typedef {string & { readonly __brand?: 'DateKey' }} DateKey */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** @param {unknown} d @returns {d is DateKey} */
export const validDate = (d) => typeof d === 'string' && DATE_RE.test(d) && addDays(d, 0) === d;

/** @param {string} s @returns {DateKey} */
export const asDateKey = (s) => {
  if (!validDate(s)) throw new RangeError(`invalid date key: ${s}`);
  return /** @type {DateKey} */ (s);
};
