// Conflict-safe Reflect & Review actions using conditional writes (R4-R9).
import { patchReviewSection, stampOfReview } from '../lib/reviews.js';
import { createExperiment, recordFollowup } from '../lib/practice.js';
import { gridTemplateFrom, updateGridCell, buildGridTemplateDoc } from '../lib/reflect-grid.js';

const reviewById = (deps, id) => (deps.getState().reviews ?? []).find((r) => r.id === id) ?? null;

const setStatus = (deps, id, entry) => deps.setState((s) => ({
  reflectStatus: { ...(s.reflectStatus ?? {}), [id]: entry },
}));

const commitDoc = async (deps, range, next, expectedStamp, draft) => {
  const ok = await deps.putIf('reviews', next, expectedStamp);
  if (ok) {
    setStatus(deps, range.id, { conflict: false, error: null, savedAt: next.updatedAt });
    return true;
  }
  setStatus(deps, range.id, {
    conflict: true,
    error: '这条反思在另一处已更新或保存失败。已保留你的内容，可合并重试或放弃草稿。',
    draft,
  });
  return false;
};

const saveSection = (deps) => async (range, section, value) => {
  const existing = reviewById(deps, range.id);
  const next = patchReviewSection(existing, range, section, value, deps.now());
  return commitDoc(deps, range, next, stampOfReview(existing), { section, value });
};

const saveDeep = (deps) => async (range, deepFields, { remindTomorrow = false } = {}) => {
  const existing = reviewById(deps, range.id);
  const ts = deps.now();
  let next = patchReviewSection(existing, range, 'deep', deepFields, ts);
  if (remindTomorrow) {
    const exp = createExperiment({ text: deepFields.nextAction, sourceDate: range.start, sourceMode: 'deep' }, ts);
    next = { ...next, experiment: exp };
  }
  const ok = await commitDoc(deps, range, next, stampOfReview(existing), { section: 'deep', value: deepFields, remindTomorrow });
  if (ok) deps.toast(remindTomorrow && next.experiment ? `已保存反思，明天 (${next.experiment.dueDate}) 提醒试一次。` : '反思已保存。');
  return ok;
};

const saveFollowup = (deps) => async (range, dueItem, answer) => {
  const existing = reviewById(deps, range.id);
  const next = recordFollowup(existing, range, dueItem, answer, deps.now());
  const ok = await commitDoc(deps, range, next, stampOfReview(existing), { section: 'followup', dueItem, answer });
  if (ok) deps.toast('已记录本次尝试结果。');
  return ok;
};

const saveGridCell = (deps) => async (range, cellId, patch, { remindTomorrow = false, nextAction = '' } = {}) => {
  const existing = reviewById(deps, range.id);
  const tpl = gridTemplateFrom(deps.getState().settings);
  const cells = updateGridCell(existing?.grid?.cells, tpl, cellId, patch);
  const ts = deps.now();
  let next = patchReviewSection(existing, range, 'grid', { cells }, ts);
  if (remindTomorrow && nextAction.trim()) {
    next = { ...next, experiment: createExperiment({ text: nextAction, sourceDate: range.start, sourceMode: 'grid' }, ts) };
  }
  const ok = await commitDoc(deps, range, next, stampOfReview(existing), { section: 'grid', cellId, patch, remindTomorrow, nextAction });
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
  if (d.section === 'deep') return api.saveDeep(range, d.value, { remindTomorrow: d.remindTomorrow });
  if (d.section === 'grid') return api.saveGridCell(range, d.cellId, d.patch, { remindTomorrow: d.remindTomorrow, nextAction: d.nextAction });
  if (d.section === 'followup') return api.saveFollowup(range, d.dueItem, d.answer);
  return api.saveSection(range, d.section, d.value);
};

export const createReflectActions = (deps) => {
  const section = saveSection(deps);
  const api = {
    saveSection: section,
    saveQuick: (range, fields) => section(range, 'quick', fields),
    saveSummary: (range, text) => section(range, 'summary', text),
    saveDeep: saveDeep(deps),
    saveFollowup: saveFollowup(deps),
    saveGridCell: saveGridCell(deps),
    saveGridDefault: saveGridDefault(deps),
    saveRetro: (range, fields) => section(range, 'retro', fields).then((ok) => { if (ok) deps.toast('阶段回顾已保存。'); return ok; }),
    discardConflict: (range) => setStatus(deps, range.id, { conflict: false, error: null, draft: null }),
  };
  return { ...api, retryConflict: retryConflict(deps, api) };
};
