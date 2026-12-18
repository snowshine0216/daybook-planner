// Pure persistence-boundary validation for completion summaries and Reflect sections (R1/V2).
import { validDate } from './dates-check.js';

export const MAX_REFLECT_TEXT = 10_000;
export const OUTCOMES = Object.freeze(['tried', 'not-tried', 'no-chance']);
export const SOURCE_MODES = Object.freeze(['deep', 'grid']);

const DEEP_FIELDS = ['promiseCheck', 'event', 'assumption', 'nextAction', 'facts', 'feelings', 'gap', 'revisedAssumption'];
const RETRO_FIELDS = ['goalVsActual', 'attribution', 'validAssumptions', 'falsifiedAssumptions', 'nextMethod'];

/** @param {unknown} v @returns {v is Record<string, any>} */
const isRec = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
/** @param {unknown} v @param {number} [max] */
const optStr = (v, max = MAX_REFLECT_TEXT) => v === undefined || v === null || (typeof v === 'string' && v.length <= max);

/** @param {unknown} value @returns {string | null} */
export const completionError = (value) => {
  if (value === undefined || value === null) return null;
  if (!isRec(value)) return 'item completion must be an object';
  if (!optStr(value.accomplished) || !optStr(value.unfinished)) return 'item completion text must be string <= 10000 chars';
  if (!optStr(value.updatedAt, 64)) return 'item completion updatedAt must be a timestamp string';
  return null;
};

/** @param {unknown} deep @returns {string | null} */
const deepError = (deep) => {
  if (deep === undefined || deep === null) return null;
  if (!isRec(deep)) return 'review deep section must be an object';
  if (!optStr(deep.linkedTaskId, 200)) return 'review deep linkedTaskId must be a string';
  if (DEEP_FIELDS.some((k) => !optStr(deep[k]))) return 'review deep fields must be strings <= 10000 chars';
  return null;
};

/** @param {unknown} cell @returns {boolean} */
const validCell = (cell) => isRec(cell)
  && typeof cell.id === 'string' && cell.id.length > 0 && cell.id.length <= 64
  && optStr(cell.title, 200) && optStr(cell.prompt, 500) && optStr(cell.text)
  && (cell.custom === undefined || typeof cell.custom === 'boolean');

/** @param {unknown} grid @returns {string | null} */
const gridError = (grid) => {
  if (grid === undefined || grid === null) return null;
  if (!isRec(grid)) return 'review grid section must be an object';
  if (grid.cells !== undefined && (!Array.isArray(grid.cells) || grid.cells.length > 9 || !grid.cells.every(validCell))) {
    return 'review grid cells must be an array of up to 9 valid cells';
  }
  return null;
};

/** @param {unknown} exp @returns {string | null} */
const experimentError = (exp) => {
  if (exp === undefined || exp === null) return null;
  if (!isRec(exp)) return 'review experiment must be an object';
  if (typeof exp.text !== 'string' || exp.text.length > MAX_REFLECT_TEXT) return 'review experiment text must be a string';
  if (!validDate(exp.sourceDate) || !validDate(exp.dueDate)) return 'review experiment dates must be YYYY-MM-DD';
  if (exp.sourceMode !== undefined && !SOURCE_MODES.includes(exp.sourceMode)) return 'review experiment sourceMode invalid';
  if (!optStr(exp.createdAt, 64)) return 'review experiment createdAt invalid';
  return null;
};

/** @param {unknown} fu @returns {string | null} */
const followupError = (fu) => {
  if (fu === undefined || fu === null) return null;
  if (!isRec(fu)) return 'review followup must be an object';
  if (!validDate(fu.sourceDate) || !validDate(fu.dueDate)) return 'review followup dates must be YYYY-MM-DD';
  if (typeof fu.actionText !== 'string' || fu.actionText.length > MAX_REFLECT_TEXT) return 'review followup actionText must be a string';
  if (!OUTCOMES.includes(fu.outcome)) return 'review followup outcome must be tried, not-tried, or no-chance';
  if (!optStr(fu.note) || !optStr(fu.respondedAt, 64)) return 'review followup note/respondedAt invalid';
  return null;
};

/** @param {unknown} retro @returns {string | null} */
const retroError = (retro) => {
  if (retro === undefined || retro === null) return null;
  if (!isRec(retro)) return 'review retro section must be an object';
  if (RETRO_FIELDS.some((k) => !optStr(retro[k]))) return 'review retro fields must be strings <= 10000 chars';
  return null;
};

/** @param {Record<string, any>} doc @returns {string | null} */
export const reviewReflectError = (doc) => {
  if (doc.rev !== undefined && (!Number.isInteger(doc.rev) || doc.rev < 0)) return 'review rev must be a non-negative integer';
  return deepError(doc.deep) ?? gridError(doc.grid) ?? experimentError(doc.experiment) ?? followupError(doc.followup) ?? retroError(doc.retro);
};

/** @param {Record<string, any>} doc @returns {string | null} */
export const gridTemplateError = (doc) => {
  if (doc.id !== 'reflect-grid-template') return null;
  if (!Array.isArray(doc.cells) || doc.cells.length !== 9) return 'reflect-grid-template needs 9 cells';
  const ok = doc.cells.every((c) => isRec(c) && typeof c.id === 'string' && c.id.length > 0 && optStr(c.title, 200) && optStr(c.prompt, 500));
  return ok ? null : 'reflect-grid-template has invalid cell shape';
};
