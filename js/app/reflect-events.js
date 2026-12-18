// Delegated handlers for Reflect, 九宫格, 阶段回顾, and Recall navigation (R4-R10).
import { reviewRange } from './render.js';
import { dueExperimentFor } from '../lib/practice.js';

const val = (form, name) => form.elements.namedItem(name)?.value ?? '';

const readDeep = (f) => ({
  linkedTaskId: val(f, 'linkedTaskId') || null,
  promiseCheck: val(f, 'promiseCheck'),
  event: val(f, 'event'),
  assumption: val(f, 'assumption'),
  nextAction: val(f, 'nextAction'),
  facts: val(f, 'facts'),
  feelings: val(f, 'feelings'),
  gap: val(f, 'gap'),
  revisedAssumption: val(f, 'revisedAssumption'),
});

const readRetro = (f) => ({
  goalVsActual: val(f, 'goalVsActual'),
  attribution: val(f, 'attribution'),
  validAssumptions: val(f, 'validAssumptions'),
  falsifiedAssumptions: val(f, 'falsifiedAssumptions'),
  nextMethod: val(f, 'nextMethod'),
});

const applyStarter = (d) => {
  const form = document.querySelector('[data-form="reflect-grid"]');
  if (!form) return;
  const t = form.elements.namedItem('cellTitle');
  const p = form.elements.namedItem('cellPrompt');
  if (t) t.value = d.title ?? '';
  if (p) p.value = d.prompt ?? '';
};

export const reflectHandlers = ({ getState, setState, go, reflect, targetDate }) => ({
  'open-reflect': (d) => go('review', { cursor: d.date || targetDate(), reviewKind: 'day', reflectMode: 'deep', reflectLinkedTask: undefined }),
  'reflect-mode': (d) => setState({ reflectMode: d.mode }),
  'open-reflect-hit': (d) => go('review', { cursor: d.date || targetDate(), reviewKind: d.kind || 'day', reflectMode: d.mode || 'deep' }),
  'reflect-tip-toggle': () => setState((s) => ({ reflectTip: { open: !s.reflectTip?.open, groupId: s.reflectTip?.groupId ?? 'judge', index: s.reflectTip?.index ?? 0 } })),
  'reflect-tip-group': (d) => setState({ reflectTip: { open: true, groupId: d.group, index: 0 } }),
  'reflect-tip-next': () => setState((s) => ({ reflectTip: { open: true, groupId: s.reflectTip?.groupId ?? 'judge', index: (s.reflectTip?.index ?? 0) + 1 } })),
  'reflect-tip-close': () => setState((s) => ({ reflectTip: { ...(s.reflectTip ?? { groupId: 'judge', index: 0 }), open: false } })),
  'grid-select': (d) => setState({ reflectGridCell: d.cell }),
  'grid-starter': (d) => applyStarter(d),
  'grid-save-default': () => reflect.saveGridDefault(reviewRange(getState())),
  'reflect-retry': () => reflect.retryConflict(reviewRange(getState())),
  'reflect-discard': () => reflect.discardConflict(reviewRange(getState())),
});

export const reflectForms = ({ getState, reflect }) => ({
  'reflect-deep': (f) => reflect.saveDeep(reviewRange(getState()), readDeep(f), { remindTomorrow: Boolean(f.elements.namedItem('remindTomorrow')?.checked) }),
  'reflect-followup': (f) => {
    const s = getState();
    const range = reviewRange(s);
    const due = dueExperimentFor(s.reviews, range.start);
    if (due) reflect.saveFollowup(range, due, { outcome: val(f, 'outcome'), note: val(f, 'note') });
  },
  'reflect-grid': (f) => reflect.saveGridCell(reviewRange(getState()), f.dataset.cell, {
    title: val(f, 'cellTitle'), prompt: val(f, 'cellPrompt'), text: val(f, 'text'), custom: true,
  }, { remindTomorrow: Boolean(f.elements.namedItem('remindTomorrow')?.checked), nextAction: val(f, 'nextAction') }),
  'reflect-retro': (f) => reflect.saveRetro(reviewRange(getState()), readRetro(f)),
});

export const reflectChange = ({ setState }) => (el) => {
  if (!el.dataset.reflectTask) return false;
  setState({ reflectLinkedTask: el.value });
  return true;
};
