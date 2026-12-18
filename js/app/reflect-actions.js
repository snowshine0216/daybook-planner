// Conflict-safe Reflect & Review actions using conditional writes and single experiment owner (R4-R9, F2, F5).
import { patchReviewSection, stampOfReview } from '../lib/reviews.js';
import { resolveExperiment, recordFollowup } from '../lib/practice.js';
import { gridTemplateFrom, updateGridCell, buildGridTemplateDoc } from '../lib/reflect-grid.js';
import { clearDraft } from '../lib/drafts.js';

const reviewById = (deps, id) => (deps.getState().reviews ?? []).find((r) => r.id === id) ?? null;

const setStatus = (deps, id, entry, clearKeys = []) => deps.setState((s) => {
  const drafts = clearKeys.reduce((acc, k) => clearDraft(acc, k), s.drafts ?? {});
  return { drafts, reflectStatus: { ...(s.reflectStatus ?? {}), [id]: entry } };
});

const commitDoc = async (deps, range, next, expectedStamp, draft, clearKeys = []) => {
  const ok = await deps.putIf('reviews', next, expectedStamp);
  if (ok) {
    setStatus(deps, range.id, { conflict: false, error: null, savedAt: next.updatedAt }, clearKeys);
    return true;
  }
  setStatus(deps, range.id, {
    conflict: true,
    error: '这条反思在另一处已更新或保存失败。已保留你的内容，可合并重试或放弃草稿。',
    draft,
    clearKeys,
  });
  return false;
};

const saveSection = (deps) => async (range, section, value, { baseStamp = null } = {}) => {
  const existing = reviewById(deps, range.id);
  const next = patchReviewSection(existing, range, section, value, deps.now());
  const expected = baseStamp ?? stampOfReview(existing);
  return commitDoc(deps, range, next, expected, { section, value }, [`${range.id}:${section}`]);
};

const deepToast = (prevExp, nextExp, remindTomorrow) => {
  if (remindTomorrow && nextExp?.sourceMode === 'deep') return `已保存反思，明天 (${nextExp.dueDate}) 提醒试一次。`;
  if (prevExp?.sourceMode === 'deep' && !nextExp) return '已保存反思，已取消明日提醒。';
  return '反思已保存。';
};

const saveDeep = (deps) => async (range, deepFields, opts = {}) => {
  const { remindTomorrow = false, remindTouched = true, baseStamp = null } = opts;
  const existing = reviewById(deps, range.id);
  const ts = deps.now();
  let next = patchReviewSection(existing, range, 'deep', deepFields, ts);
  if (remindTouched) {
    const text = Object.hasOwn(deepFields, 'nextAction') ? deepFields.nextAction : (existing?.deep?.nextAction ?? '');
    next = { ...next, experiment: resolveExperiment(existing?.experiment ?? null, { sourceMode: 'deep', sourceDate: range.start, text, remindTomorrow }, ts) };
  }
  const draft = { section: 'deep', value: deepFields, remindTomorrow, remindTouched };
  const ok = await commitDoc(deps, range, next, baseStamp ?? stampOfReview(existing), draft, [`${range.id}:deep`]);
  if (ok) deps.toast(deepToast(existing?.experiment, next.experiment, remindTomorrow));
  return ok;
};

const saveFollowup = (deps) => async (range, dueItem, answer, { baseStamp = null } = {}) => {
  const existing = reviewById(deps, range.id);
  const next = recordFollowup(existing, range, dueItem, answer, deps.now());
  const draft = { section: 'followup', dueItem, answer };
  const ok = await commitDoc(deps, range, next, baseStamp ?? stampOfReview(existing), draft, [`${range.id}:followup`]);
  if (ok) deps.toast('已记录本次尝试结果。');
  return ok;
};

const saveGridCell = (deps) => async (range, cellId, patch, opts = {}) => {
  const { remindTomorrow = false, remindTouched = true, nextAction = '', baseStamp = null } = opts;
  const existing = reviewById(deps, range.id);
  const tpl = gridTemplateFrom(deps.getState().settings);
  const cells = updateGridCell(existing?.grid?.cells, tpl, cellId, patch);
  const ts = deps.now();
  let next = patchReviewSection(existing, range, 'grid', { cells }, ts);
  if (remindTouched) {
    next = { ...next, experiment: resolveExperiment(existing?.experiment ?? null, { sourceMode: 'grid', sourceDate: range.start, text: nextAction, remindTomorrow }, ts) };
  }
  const draft = { section: 'grid', cellId, patch, remindTomorrow, remindTouched, nextAction };
  const clearKeys = [`${range.id}:grid:${cellId}`, ...(remindTouched ? [`${range.id}:grid-exp`] : [])];
  const ok = await commitDoc(deps, range, next, baseStamp ?? stampOfReview(existing), draft, clearKeys);
  if (ok) deps.toast('九宫格已保存。');
  return ok;
};

const saveGridDefault = (deps) => async (range) => {
  const existing = reviewById(deps, range.id);
  const tpl = gridTemplateFrom(deps.getState().settings);
  const cells = existing?.grid?.cells?.length ? existing.grid.cells : tpl;
  const ok = await deps.put('settings', buildGridTemplateDoc(cells, deps.now()));
  if (ok) deps.toast('已保存为以后九宫格的默认布局。');
  return ok;
};

const retryConflict = (deps, api) => async (range) => {
  const d = deps.getState().reflectStatus?.[range.id]?.draft;
  if (!d) return false;
  if (d.section === 'deep') return api.saveDeep(range, d.value, { remindTomorrow: d.remindTomorrow, remindTouched: d.remindTouched ?? true });
  if (d.section === 'grid') return api.saveGridCell(range, d.cellId, d.patch, { remindTomorrow: d.remindTomorrow, remindTouched: d.remindTouched ?? true, nextAction: d.nextAction });
  if (d.section === 'followup') return api.saveFollowup(range, d.dueItem, d.answer);
  return api.saveSection(range, d.section, d.value);
};

const discardConflict = (deps) => (range) => deps.setState((s) => ({
  drafts: (s.reflectStatus?.[range.id]?.clearKeys ?? []).reduce((drafts, key) => clearDraft(drafts, key), s.drafts ?? {}),
  reflectStatus: { ...(s.reflectStatus ?? {}), [range.id]: { conflict: false, error: null, draft: null } },
}));

export const createReflectActions = (deps) => {
  const section = saveSection(deps);
  const api = {
    saveSection: section,
    saveQuick: (range, fields, opts) => section(range, 'quick', fields, opts),
    saveSummary: (range, text) => section(range, 'summary', text),
    saveDeep: saveDeep(deps),
    saveFollowup: saveFollowup(deps),
    saveGridCell: saveGridCell(deps),
    saveGridDefault: saveGridDefault(deps),
    saveRetro: (range, fields, opts) => section(range, 'retro', fields, opts).then((ok) => { if (ok) deps.toast('阶段回顾已保存。'); return ok; }),
    discardConflict: discardConflict(deps),
  };
  return { ...api, retryConflict: retryConflict(deps, api) };
};
