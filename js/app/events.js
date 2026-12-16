// Delegated DOM events -> actions / state changes.
import { shiftPeriod, todayKey } from '../lib/dates.js';
import { reviewRange } from './render.js';
import { planHandlers, planForms, planChange } from './plan-events.js';
import { goalsHandlers, goalsChange, planFileChange } from './goals-events.js';
import { parseLink } from '../lib/notebook.js';
import { coachHandlers, coachForms, coachChange, briefHandlers } from './coach-events.js';

const VIEW_UNIT = { day: 'day', week: 'week', month: 'month' };

const arm = (btn) => {
  const text = btn.textContent;
  btn.dataset.armed = '1';
  btn.textContent = btn.dataset.confirm || 'Confirm?';
  setTimeout(() => { if (btn.isConnected) { btn.dataset.armed = ''; btn.textContent = text; } }, 3000);
};

const value = (form, name) => form.elements.namedItem(name)?.value ?? '';
// After a label is added or removed the detail re-renders: keep the keyboard in the label box (T9 grade N1).
const focusLabel = () => requestAnimationFrame(() => document.getElementById('trace-label-input')?.focus());

const copyFreeDays = (btn, src, dsts) => {
  const form = btn?.closest('form');
  const val = form?.elements.namedItem(`day.${src}`)?.value ?? '';
  if (form) dsts.forEach((d) => { const el = form.elements.namedItem(`day.${d}`); if (el) el.value = val; });
};

const readFreeForm = (f) => ({
  scope: value(f, 'scope') || 'default',
  from: value(f, 'from'),
  to: value(f, 'to'),
  label: value(f, 'label'),
  cap: value(f, 'cap'),
  dayStartHour: value(f, 'dayStartHour'),
  dayEndHour: value(f, 'dayEndHour'),
  byDayText: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, value(f, `day.${d}`)])),
});

const isTyping = (el) => Boolean(el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable));
const hasSelection = () => Boolean(window.getSelection?.().toString());

const itemIdAt = (el) => { const id = el?.closest?.('[data-item]')?.dataset.item; return id && !id.startsWith('wp:') ? id : null; };

const bindClipboard = ({ getState, actions, toast, targetDate }) => {
  let clip = null;
  let lastId = null;
  const track = (e) => { const id = itemIdAt(e.target); if (id) lastId = id; };
  document.addEventListener('focusin', track);
  document.addEventListener('click', track);
  document.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || isTyping(document.activeElement) || hasSelection()) return;
    const k = e.key.toLowerCase();
    if (k === 'c') {
      const it = getState().items.find((x) => x.id === (itemIdAt(document.activeElement) ?? lastId));
      if (!it) return;
      e.preventDefault(); clip = it; toast(`Copied “${it.title}”.`);
    } else if (k === 'v' && clip) { e.preventDefault(); actions.pasteItem(clip, { date: targetDate() }); }
  });
};

export const bindEvents = ({ getState, setState, actions, dialogs, plan, ai, copyJson, targetDate, toast }) => {
  const go = (view, patch = {}) => {
    setState({ view, editingNote: null, ...patch });
    if (view === 'settings') plan.settings.load();
    if (view === 'traces') plan.traces.load(); // read fresh on every visit: other tabs keep adding calls
    if (location.hash.slice(1) !== view) history.replaceState(null, '', `#${view}`);
  };

  const navigate = (dir) => {
    const s = getState();
    if (dir === 0) { setState({ cursor: todayKey() }); return; }
    const unit = s.view === 'review' ? s.reviewKind : VIEW_UNIT[s.view] ?? 'day';
    const next = shiftPeriod(unit, s.cursor, dir);
    setState({ cursor: next });
    actions.materializeRecurrences?.(next);
  };

  const handlers = {
    toggle: (d) => actions.toggle(d.id),
    edit: (d) => dialogs.openEdit(d.id),
    defer: (d) => dialogs.openDefer(d.id),
    duplicate: (d) => actions.duplicateItem(d.id),
    'open-day': (d) => d.date && go('day', { cursor: d.date }),
    'review-kind': (d) => setState({ reviewKind: d.kind }),
    tag: (d) => { const s = getState(); go('notebook', { noteTag: s.view === 'notebook' && s.noteTag === d.tag ? '' : d.tag }); },
    'note-kind': (d) => setState({ noteKind: d.kind }),
    'ov-goal': (d) => setState({ ovGoal: d.goal }),
    'note-goal': (d) => go('notebook', { noteLink: d.link, noteKind: '', noteTag: '', noteQuery: '' }),
    'goal-toggle': (d) => actions.toggleGoal(d.id),
    'goal-del': (d) => actions.deleteGoal(d.id),
    'note-del': (d) => actions.deleteNote(d.id),
    'note-edit': (d) => setState({ editingNote: d.id }),
    'note-cancel': () => setState({ editingNote: null }),
    'ai-run': () => ai.run(),
    'ai-stop': () => ai.stop(),
    'ai-save': () => { const s = getState(); if (s.ai?.text) actions.saveReview(reviewRange(s), { summary: s.ai.text }); },
    'load-examples': () => actions.loadExamples(),
    'clear-examples': () => actions.clearExamples(),
    'copy-json': () => copyJson(),
    ...planHandlers({ getState, setState, plan }),
    ...goalsHandlers({ getState, setState, roadmap: plan.roadmap, io: plan.io }),
    'settings-refresh': () => plan.settings.load(),
    'plan-free-toggle': () => setState((s) => ({ freeEditorOpen: !s.freeEditorOpen })),
    'ft-copy-weekdays': (_d, btn) => copyFreeDays(btn, 1, [2, 3, 4, 5]),
    'ft-copy-weekend': (_d, btn) => copyFreeDays(btn, 6, [0]),
    'ft-range-del': (d) => plan.settings.deleteFreeRange(d.id),
    'trace-open': (d) => plan.traces.open(d.id),
    'trace-close': () => plan.traces.close(),
    'trace-label-del': (d) => plan.traces.removeLabel(d.id, d.label).then(focusLabel),
    'trace-promote': (d) => plan.traces.promote(d.id),
    ...coachHandlers(plan.coach),
    ...briefHandlers(plan.briefs),
  };

  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-view]');
    if (tab) { go(tab.dataset.view); return; }
    const nav = e.target.closest('[data-nav]');
    if (nav) { navigate(Number(nav.dataset.nav)); return; }
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    if (btn.hasAttribute('data-confirm') && btn.dataset.armed !== '1') { arm(btn); return; }
    handlers[btn.dataset.action]?.(btn.dataset, btn);
  });

  const forms = {
    'quick-add': (f) => {
      const input = f.elements.namedItem('title');
      actions.quickAdd(input.value, value(f, 'target') === 'inbox' ? null : targetDate());
      input.value = '';
    },
    capture: (f) => {
      const input = f.elements.namedItem('text');
      const mood = Number(value(f, 'mood')) || null;
      actions.capture({ text: input.value, date: targetDate(), mood, kind: value(f, 'kind'), link: parseLink(value(f, 'link')) });
      input.value = '';
      f.elements.namedItem('kind').value = 'thought';
      f.elements.namedItem('link').value = '';
      f.querySelectorAll('input[name=mood]').forEach((r) => { r.checked = false; });
    },
    goal: (f) => {
      const input = f.elements.namedItem('title');
      actions.addGoal(f.dataset.period, f.dataset.key, input.value);
      input.value = '';
    },
    reflect: (f) => actions.saveReview(reviewRange(getState()), {
      wins: value(f, 'wins'), blockers: value(f, 'blockers'), focus: value(f, 'focus'),
    }),
    'note-edit': (f) => { actions.saveNote(f.dataset.id, value(f, 'text'), { kind: value(f, 'kind'), link: parseLink(value(f, 'link')) }); setState({ editingNote: null }); },
    ...planForms({ getState, plan }),
    ...coachForms(plan.coach),
    'trace-label-form': (f) => { plan.traces.addLabel(f.dataset.id, value(f, 'label')).then(focusLabel); f.reset(); },
    'free-time-save': (f) => plan.settings.saveFreeTime(readFreeForm(f)),
  };

  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.dataset.wipe) { e.preventDefault(); plan.settings.wipe(f.dataset.wipe, value(f, 'confirm')); return; }
    const handler = forms[f.id] ?? forms[f.dataset.form];
    if (!handler) return;
    e.preventDefault();
    handler(f);
  });

  const onTreeChange = goalsChange(plan.roadmap);
  const onPlanFile = planFileChange(plan.io);
  const onPlanCap = planChange(plan);
  const onCoachChat = coachChange(plan.coach);
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement)) return;
    if (el.dataset.ftScope !== undefined) {
      el.closest('form')?.querySelectorAll('[data-ft-range]').forEach((n) => { n.hidden = el.value !== 'range'; });
      return;
    }
    if (el.dataset.setting) { plan.settings.change(el.dataset.setting, el.type === 'checkbox' ? el.checked : el.value); return; }
    if (el.dataset.traceFilter) { plan.traces.filter(el.dataset.traceFilter, el.value); return; }
    if (!onCoachChat(el) && !onPlanCap(el) && !onPlanFile(el)) onTreeChange(el);
  });

  document.addEventListener('input', (e) => {
    const key = e.target.dataset?.bind;
    if (key) setState({ [key]: e.target.value });
  });

  bindClipboard({ getState, actions, toast, targetDate });

  window.addEventListener('hashchange', () => {
    const v = location.hash.slice(1);
    const view = v === 'journal' ? 'notebook' : v;
    if (['day', 'week', 'month', 'plan', 'goals', 'coach', 'notebook', 'overview', 'review', 'traces', 'settings'].includes(view) && view !== getState().view) go(view);
  });
};
