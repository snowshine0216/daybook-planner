// A reflection per period, keyed by the period id (day-…, week-…, month-…).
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
  updatedAt: now,
});
