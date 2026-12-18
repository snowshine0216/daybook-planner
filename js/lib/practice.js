// Pure next-day experiment continuity and period evidence selectors (R6/R9).
import { addDays, periodRange } from './dates.js';
import { validDate } from './dates-check.js';
import { OUTCOMES, SOURCE_MODES } from './reflect-shapes.js';
import { patchReviewSection } from './reviews.js';

/** @param {string} date @returns {string} */
export const nextDayOf = (date) => addDays(date, 1);
/** @param {string} date @returns {string} */
export const prevDayOf = (date) => addDays(date, -1);

/** @param {{ text?: string, sourceDate: string, sourceMode?: 'deep' | 'grid' }} opts @param {string} now */
export const createExperiment = ({ text = '', sourceDate, sourceMode = 'deep' }, now) => {
  const cleaned = String(text).trim();
  if (!cleaned || !validDate(sourceDate)) return null;
  const mode = SOURCE_MODES.includes(sourceMode) ? sourceMode : 'deep';
  return { text: cleaned, sourceDate, dueDate: nextDayOf(sourceDate), sourceMode: mode, createdAt: now };
};

/** @param {Record<string, any> | null | undefined} experiment @param {string} sourceDate @param {'deep' | 'grid'} sourceMode */
export const experimentOwnedBy = (experiment, sourceDate, sourceMode) => Boolean(
  experiment && experiment.sourceDate === sourceDate && (experiment.sourceMode ?? 'deep') === sourceMode,
);

/** @param {Record<string, any> | null | undefined} existing @param {{ sourceMode: 'deep' | 'grid', sourceDate: string, text?: string, remindTomorrow: boolean }} opts @param {string} now */
export const resolveExperiment = (existing, { sourceMode, sourceDate, text = '', remindTomorrow }, now) => {
  const owns = experimentOwnedBy(existing, sourceDate, sourceMode);
  const cleaned = String(text ?? '').trim();
  if (remindTomorrow && cleaned) return createExperiment({ text: cleaned, sourceDate, sourceMode }, now);
  return owns ? null : (existing ?? null);
};

/** @param {readonly Record<string, any>[]} reviews @param {string} targetDate */
export const dueExperimentFor = (reviews, targetDate) => {
  if (!validDate(targetDate)) return null;
  const srcDate = prevDayOf(targetDate);
  const src = (reviews ?? []).find((r) => r.id === `day-${srcDate}`);
  const exp = src?.experiment;
  if (!exp || exp.sourceDate !== srcDate || exp.dueDate !== targetDate || !String(exp.text ?? '').trim()) return null;
  const target = (reviews ?? []).find((r) => r.id === `day-${targetDate}`);
  const fu = target?.followup && target.followup.sourceDate === srcDate && target.followup.dueDate === targetDate ? target.followup : null;
  return { sourceDate: srcDate, dueDate: targetDate, text: exp.text, sourceMode: exp.sourceMode ?? 'deep', followup: fu };
};

/** @param {Record<string, any> | null | undefined} existingTarget @param {{ id: string, kind: 'day' | 'week' | 'month', start: string, end: string }} targetRange @param {{ sourceDate: string, dueDate: string, text: string }} dueItem @param {{ outcome: string, note?: string }} answer @param {string} now */
export const recordFollowup = (existingTarget, targetRange, dueItem, { outcome, note = '' }, now) => {
  if (!OUTCOMES.includes(outcome)) throw new Error(`invalid followup outcome: ${outcome}`);
  const snapshotText = existingTarget?.followup?.sourceDate === dueItem.sourceDate
    ? existingTarget.followup.actionText
    : dueItem.text;
  const followup = {
    sourceDate: dueItem.sourceDate,
    dueDate: dueItem.dueDate,
    actionText: snapshotText,
    outcome,
    note: String(note ?? '').trim(),
    respondedAt: now,
  };
  return patchReviewSection(existingTarget, targetRange, 'followup', followup, now);
};

/** @param {readonly Record<string, any>[]} reviews @param {{ start: string, end: string }} range */
export const periodExperiments = (reviews, range) => {
  const byId = new Map((reviews ?? []).map((r) => [r.id, r]));
  return (reviews ?? [])
    .filter((r) => r.kind === 'day' && r.experiment?.dueDate && r.experiment.dueDate >= range.start && r.experiment.dueDate <= range.end)
    .map((r) => {
      const exp = r.experiment;
      const target = byId.get(`day-${exp.dueDate}`);
      const fu = target?.followup && target.followup.sourceDate === exp.sourceDate ? target.followup : null;
      return {
        sourceDate: exp.sourceDate,
        dueDate: exp.dueDate,
        text: fu ? fu.actionText : exp.text,
        outcome: fu ? fu.outcome : null,
        note: fu ? fu.note : '',
      };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.sourceDate.localeCompare(b.sourceDate));
};

/** @param {readonly Record<string, any>[]} reviews @param {{ kind: 'day' | 'week' | 'month', start: string, end: string }} range */
export const previousPeriodMethod = (reviews, range) => {
  if (range.kind !== 'week' && range.kind !== 'month') return null;
  const prev = periodRange(range.kind, addDays(range.start, -1));
  const doc = (reviews ?? []).find((r) => r.id === prev.id);
  const nextMethod = String(doc?.retro?.nextMethod ?? '').trim();
  return nextMethod ? { periodId: prev.id, start: prev.start, end: prev.end, nextMethod } : null;
};

/** @param {readonly Record<string, any>[]} reviews @param {{ kind: 'day' | 'week' | 'month', start: string, end: string }} range */
export const weeklyLessonsInMonth = (reviews, range) => {
  if (range.kind !== 'month') return [];
  return (reviews ?? [])
    .filter((r) => r.kind === 'week' && r.end >= range.start && r.start <= range.end)
    .filter((r) => Boolean(r.retro && Object.values(r.retro).some((v) => String(v ?? '').trim())))
    .map((r) => ({ id: r.id, start: r.start, end: r.end, partial: r.start < range.start || r.end > range.end, retro: r.retro }))
    .sort((a, b) => a.start.localeCompare(b.start));
};
