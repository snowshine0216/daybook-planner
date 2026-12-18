// A reflection per period, keyed by the period id (day-…, week-…, month-…).
/** @typedef {{ id: string, kind: 'day' | 'week' | 'month', start: string, end: string }} ReviewRange */

/** @param {Record<string, any> | null | undefined} doc @returns {string} */
export const stampOfReview = (doc) => (doc ? String(doc.rev ?? doc.updatedAt ?? '') : 'none');

/** @param {Record<string, any> | null | undefined} existing @param {ReviewRange} range @param {Record<string, any>} patch @param {string} now */
export const upsertReview = (existing, range, patch, now) => ({
  id: range.id,
  kind: range.kind,
  start: range.start,
  end: range.end,
  wins: '',
  blockers: '',
  focus: '',
  summary: '',
  createdAt: now,
  ...(existing ?? {}),
  ...patch,
  rev: existing && Number.isInteger(existing.rev) ? existing.rev + 1 : 1,
  updatedAt: now,
});

/** @param {Record<string, any> | null | undefined} existing @param {ReviewRange} range @param {string} section @param {any} value @param {string} now */
export const patchReviewSection = (existing, range, section, value, now) => {
  if (section === 'quick') {
    const keys = ['wins', 'blockers', 'focus'].filter((k) => value && Object.hasOwn(value, k));
    const patch = Object.fromEntries(keys.map((k) => [k, String(value[k] ?? '')]));
    return upsertReview(existing, range, patch, now);
  }
  if (section === 'summary') return upsertReview(existing, range, { summary: String(value ?? '') }, now);
  if (section === 'deep') return upsertReview(existing, range, { deep: { ...(existing?.deep ?? {}), ...value } }, now);
  if (section === 'retro') return upsertReview(existing, range, { retro: { ...(existing?.retro ?? {}), ...value } }, now);
  if (['grid', 'experiment', 'followup'].includes(section)) return upsertReview(existing, range, { [section]: value }, now);
  throw new Error(`unknown review section: ${section}`);
};
