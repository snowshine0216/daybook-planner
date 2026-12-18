// Delegated handlers for Reflect, 九宫格, 阶段回顾, Recall, and entity-keyed draft tracking (R4-R10, F2, F4, F5).
import { reviewRange } from './render.js';
import { dueExperimentFor } from '../lib/practice.js';
import { stampOfReview } from '../lib/reviews.js';
import { getDraft, setDraftField, setDraftFields } from '../lib/drafts.js';

const val = (form, name) => form.elements.namedItem(name)?.value ?? '';
const readAll = (f, names) => Object.fromEntries(names.map((n) => [n, n === 'linkedTaskId' ? (val(f, n) || null) : val(f, n)]));
const DEEP_FIELDS = ['linkedTaskId', 'promiseCheck', 'event', 'assumption', 'nextAction', 'facts', 'feelings', 'gap', 'revisedAssumption'];
const RETRO_FIELDS = ['goalVsActual', 'attribution', 'validAssumptions', 'falsifiedAssumptions', 'nextMethod'];
const QUICK_FIELDS = ['wins', 'blockers', 'focus'];

const reviewStamp = (s, rangeId) => stampOfReview((s.reviews ?? []).find((r) => r.id === rangeId));

const pickFields = (f, draft, names) => {
  if (!draft?.dirty) return readAll(f, names);
  const touched = names.filter((n) => Object.hasOwn(draft.dirty, n));
  return Object.fromEntries(touched.map((n) => [n, n === 'linkedTaskId' ? (val(f, n) || null) : val(f, n)]));
};

const gridPatch = (form, draft) => {
  const fields = pickFields(form, draft ?? { dirty: {} }, ['cellTitle', 'cellPrompt', 'text']);
  return {
    ...(Object.hasOwn(fields, 'cellTitle') ? { title: fields.cellTitle, custom: true } : {}),
    ...(Object.hasOwn(fields, 'cellPrompt') ? { prompt: fields.cellPrompt, custom: true } : {}),
    ...(Object.hasOwn(fields, 'text') ? { text: fields.text } : {}),
  };
};

const draftKeyForEl = (rangeId, form, el) => {
  const kind = form.dataset.form;
  if (kind === 'reflect-deep') return `${rangeId}:deep`;
  if (kind === 'reflect-followup') return `${rangeId}:followup`;
  if (kind === 'reflect-retro') return `${rangeId}:retro`;
  if (kind === 'reflect') return `${rangeId}:quick`;
  if (kind === 'reflect-grid') return ['nextAction', 'remindTomorrow'].includes(el.name) ? `${rangeId}:grid-exp` : `${rangeId}:grid:${form.dataset.cell}`;
  return null;
};

const applyStarter = (getState, setStateSilent, d) => {
  const form = document.querySelector('[data-form="reflect-grid"]');
  if (!form) return;
  const [t, p] = [form.elements.namedItem('cellTitle'), form.elements.namedItem('cellPrompt')];
  if (t) t.value = d.title ?? '';
  if (p) p.value = d.prompt ?? '';
  const s = getState();
  const range = reviewRange(s);
  setStateSilent((st) => ({ drafts: setDraftFields(st.drafts, `${range.id}:grid:${form.dataset.cell}`, { cellTitle: d.title ?? '', cellPrompt: d.prompt ?? '' }, reviewStamp(st, range.id)) }));
};

export const reflectHandlers = ({ getState, setState, setStateSilent, go, reflect, targetDate }) => ({
  'open-reflect': (d) => go('review', { cursor: d.date || targetDate(), reviewKind: 'day', reflectMode: 'deep' }),
  'reflect-mode': (d) => setState({ reflectMode: d.mode }),
  'open-reflect-hit': (d) => go('review', { cursor: d.date || targetDate(), reviewKind: d.kind || 'day', reflectMode: d.mode || 'deep' }),
  'reflect-tip-toggle': () => setState((s) => ({ reflectTip: { open: !s.reflectTip?.open, groupId: s.reflectTip?.groupId ?? 'judge', index: s.reflectTip?.index ?? 0 } })),
  'reflect-tip-group': (d) => setState({ reflectTip: { open: true, groupId: d.group, index: 0 } }),
  'reflect-tip-next': () => setState((s) => ({ reflectTip: { open: true, groupId: s.reflectTip?.groupId ?? 'judge', index: (s.reflectTip?.index ?? 0) + 1 } })),
  'reflect-tip-close': () => setState((s) => ({ reflectTip: { ...(s.reflectTip ?? { groupId: 'judge', index: 0 }), open: false } })),
  'grid-select': (d) => setState({ reflectGridCell: d.cell }),
  'grid-starter': (d) => applyStarter(getState, setStateSilent ?? setState, d),
  'grid-save-default': () => reflect.saveGridDefault(reviewRange(getState())),
  'reflect-retry': () => reflect.retryConflict(reviewRange(getState())),
  'reflect-discard': () => reflect.discardConflict(reviewRange(getState())),
});

export const reflectForms = ({ getState, reflect }) => ({
  'reflect-deep': (f) => {
    const s = getState();
    const range = reviewRange(s);
    const draft = getDraft(s.drafts, `${range.id}:deep`);
    const remindTouched = !draft?.dirty || Object.hasOwn(draft.dirty, 'remindTomorrow') || Object.hasOwn(draft.dirty, 'nextAction');
    const fields = pickFields(f, draft, DEEP_FIELDS);
    return reflect.saveDeep(range, fields, { remindTomorrow: Boolean(f.elements.namedItem('remindTomorrow')?.checked), remindTouched, baseStamp: draft?.baseStamp ?? null });
  },
  'reflect-followup': (f) => {
    const s = getState();
    const range = reviewRange(s);
    const due = dueExperimentFor(s.reviews, range.start);
    const draft = getDraft(s.drafts, `${range.id}:followup`);
    if (due) reflect.saveFollowup(range, due, { outcome: val(f, 'outcome'), note: val(f, 'note') }, { baseStamp: draft?.baseStamp ?? null });
  },
  'reflect-grid': (f) => {
    const s = getState();
    const range = reviewRange(s);
    const cellDraft = getDraft(s.drafts, `${range.id}:grid:${f.dataset.cell}`);
    const expDraft = getDraft(s.drafts, `${range.id}:grid-exp`);
    const remindTouched = !expDraft?.dirty ? !cellDraft?.dirty : (Object.hasOwn(expDraft.dirty, 'remindTomorrow') || Object.hasOwn(expDraft.dirty, 'nextAction'));
    const baseStamp = cellDraft?.baseStamp ?? expDraft?.baseStamp ?? null;
    return reflect.saveGridCell(range, f.dataset.cell, gridPatch(f, cellDraft), { remindTomorrow: Boolean(f.elements.namedItem('remindTomorrow')?.checked), remindTouched, nextAction: val(f, 'nextAction'), baseStamp });
  },
  'reflect-retro': (f) => {
    const s = getState();
    const range = reviewRange(s);
    const draft = getDraft(s.drafts, `${range.id}:retro`);
    return reflect.saveRetro(range, pickFields(f, draft, RETRO_FIELDS), { baseStamp: draft?.baseStamp ?? null });
  },
  quickSubmit: (f) => {
    const s = getState();
    const range = reviewRange(s);
    const draft = getDraft(s.drafts, `${range.id}:quick`);
    return reflect.saveQuick(range, pickFields(f, draft, QUICK_FIELDS), { baseStamp: draft?.baseStamp ?? null });
  },
});

export const reflectTrack = ({ getState, setState, setStateSilent }) => (el) => {
  const form = el?.closest?.('form[data-form]');
  if (!form || !el.name) return false;
  const s = getState();
  const range = reviewRange(s);
  const key = draftKeyForEl(range.id, form, el);
  if (!key) return false;
  const fieldVal = el.type === 'checkbox' ? Boolean(el.checked) : (el.name === 'linkedTaskId' ? (el.value || null) : el.value);
  const update = (st) => ({ drafts: setDraftField(st.drafts, key, el.name, fieldVal, reviewStamp(st, range.id)) });
  if (el.dataset.reflectTask) { setState(update); return true; }
  (setStateSilent ?? setState)(update);
  return true;
};

export const reflectChange = reflectTrack;
