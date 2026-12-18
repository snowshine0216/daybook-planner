// Completion sheet actions: task-scoped drafts, recovery, and sequence-guarded async updates (F1).
import { toggleDone } from '../lib/model.js';
import { setCompletion, clearCompletion as clearItemCompletion } from '../lib/completion.js';
import { draftKey, dirtyOf, setDraftFields, clearDraft } from '../lib/drafts.js';

const keyFor = (id) => draftKey('comp', id);
const sameDraft = (a, b) => (a?.accomplished ?? '') === (b?.accomplished ?? '') && (a?.unfinished ?? '') === (b?.unfinished ?? '');

const makeToggle = (deps, nextSeq, getSeq) => async (id) => {
  const i = deps.find('items', id);
  if (!i) return false;
  const seq = nextSeq();
  const next = toggleDone(i, deps.now());
  if (!(await deps.put('items', next))) return false;
  if (next.status === 'done' && seq === getSeq()) {
    deps.setState({ completionPrompt: { id: next.id, draft: dirtyOf(deps.getState().drafts, keyFor(next.id)), error: null, busy: false } });
  } else if (next.status !== 'done' && deps.getState().completionPrompt?.id === next.id) {
    deps.setState({ completionPrompt: null });
  }
  return true;
};

const ownsPrompt = (s, id) => !s.completionPrompt || s.completionPrompt.id === id;

const finishSave = (deps, id, fields, ok) => {
  if (!ok) {
    deps.setState((s) => (ownsPrompt(s, id)
      ? { completionPrompt: { id, draft: fields, error: '保存失败，已保留内容，请重试。', busy: false } }
      : {}));
    return false;
  }
  deps.setState((s) => ({
    drafts: sameDraft(dirtyOf(s.drafts, keyFor(id)), fields) ? clearDraft(s.drafts, keyFor(id)) : s.drafts,
    ...(s.completionPrompt?.id === id ? { completionPrompt: null } : {}),
  }));
  deps.toast('Completion summary saved.');
  return true;
};

const makeSave = (deps) => async (id, fields) => {
  const i = deps.find('items', id);
  if (!i) return false;
  deps.setState((s) => ({
    drafts: setDraftFields(s.drafts, keyFor(id), fields),
    ...(ownsPrompt(s, id) ? { completionPrompt: { id, draft: fields, error: null, busy: true } } : {}),
  }));
  return finishSave(deps, id, fields, await deps.put('items', setCompletion(i, fields, deps.now())));
};

const makeClear = (deps) => async (id) => {
  const i = deps.find('items', id);
  if (!i || !(await deps.put('items', clearItemCompletion(i, deps.now())))) return false;
  deps.setState((s) => ({
    drafts: clearDraft(s.drafts, keyFor(id)),
    ...(s.completionPrompt?.id === id ? { completionPrompt: null } : {}),
  }));
  deps.toast('Completion summary cleared.');
  return true;
};

export const createCompletionActions = (deps) => {
  const silent = deps.setStateSilent ?? deps.setState;
  let seq = 0;
  const nextSeq = () => (seq += 1);
  return {
    toggle: makeToggle(deps, nextSeq, () => seq),
    saveCompletion: makeSave(deps),
    clearCompletion: makeClear(deps),
    draftCompletion: (id, fields) => silent((s) => ({ drafts: setDraftFields(s.drafts, keyFor(id), fields) })),
    clearCompletionDraft: (id) => silent((s) => ({ drafts: clearDraft(s.drafts, keyFor(id)) })),
    resumeCompletion: (id) => {
      if (!deps.find('items', id)) return false;
      nextSeq();
      deps.setState({ completionPrompt: { id, draft: dirtyOf(deps.getState().drafts, keyFor(id)), error: null, busy: false } });
      return true;
    },
    skipCompletion: () => { nextSeq(); deps.setState({ completionPrompt: null }); },
  };
};
