// Entry point: state container, painting, store subscriptions.
import { createCoachLock } from './io/coach-lock.js';
import { settingsPatch } from './lib/settings.js';
import { settingsApi } from './io/settings-api.js';
import { createSettingsActions } from './app/settings-actions.js';
import { todayKey } from './lib/dates.js';
import { formatShort } from './lib/format.js';
import { capOf } from './lib/free-time.js';
import { renderApp } from './app/render.js';
import { createActions } from './app/actions.js';
import { createDialogs } from './app/dialogs.js';
import { createAi } from './app/ai.js';
import { createLlmClient } from './app/llm.js';
import { createPlanActions } from './app/plan-actions.js';
import { createArrangeActions } from './app/arrange-actions.js';
import { createWeekEditActions } from './app/week-edit-actions.js';
import { createRoadmapActions } from './app/roadmap-actions.js';
import { createPlanIoActions } from './app/plan-io-actions.js';
import { downloadText, planApi } from './io/plan-file.js';
import { createTracesActions } from './app/traces-actions.js';
import { createCoachActions } from './app/coach-actions.js';
import { createBriefActions } from './app/brief-actions.js';
import { createReflectActions } from './app/reflect-actions.js';
import { tracesApi } from './io/traces-api.js';
import { enableGridKeys } from './io/grid-keys.js';
import { bindEvents } from './app/events.js';
import { enableDrag } from './io/drag.js';
import { enableResize } from './io/resize.js';
import { openStore, openSample, COLLECTIONS } from './io/store.js';
import { captureDrafts, restoreDrafts, replaceView } from './io/preserve.js';

const VIEWS = ['day', 'week', 'month', 'plan', 'goals', 'coach', 'notebook', 'overview', 'review', 'traces', 'settings'];
// Journal became Notebook (T11): old #journal bookmarks still land there.
const hashView = () => { const h = location.hash.slice(1); return h === 'journal' ? 'notebook' : h; };
const $ = (sel) => document.querySelector(sel);
const makeId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const now = () => new Date().toISOString();

const initialState = () => ({
  view: VIEWS.includes(hashView()) ? hashView() : 'day',
  cursor: todayKey(),
  today: todayKey(),
  nowHour: new Date().getHours(),
  reviewKind: 'week',
  items: [], notes: [], goals: [], reviews: [], pursuits: [], availability: [], milestones: [], weekTargets: [], roadmaps: [], chats: [], briefs: [], settings: [], recurrences: [],
  ...settingsPatch([]), briefRunning: {},
  coach: null, settingsInfo: null, settingsBusy: false,
  roadmap: null, rmZoom: 'month', roadmapRound: 0, planImport: null,
  traces: [], tracesStatus: 'idle', traceFilters: {}, traceOpen: null,
  intake: null, editingPursuit: null,
  arrangement: null, planCap: 3, intakeRound: 0, freeEditorOpen: false, editingFreeRange: null,
  loaded: [],
  store: { kind: 'connecting', note: 'Opening your planner…' },
  noteQuery: '', noteTag: '', noteKind: '', noteLink: '', recallQuery: '',
  ovQuery: '', ovStatus: 'open', ovGoal: '', ovWhen: '',
  editingNote: null, completionPrompt: null, drafts: {}, reflectMode: 'quick', reflectTip: { open: false, groupId: 'judge', index: 0 }, reflectGridCell: 'c1', reflectStatus: {}, ai: null, aiAvailable: false, readOnly: false,
});

const createToast = (el) => {
  let timer = 0;
  return (message, undo) => {
    clearTimeout(timer);
    el.querySelector('.toast-msg').textContent = message;
    const btn = el.querySelector('.toast-undo');
    btn.hidden = !undo;
    btn.onclick = undo ? () => { undo(); el.hidden = true; } : null;
    el.hidden = false;
    timer = setTimeout(() => { el.hidden = true; }, undo ? 7000 : 4000);
  };
};

{
  let state = initialState();
  let store = null;
  const getState = () => state;
  const viewEl = $('#view');
  // The capture form is static; only its link choices follow the data. Keep the user's pick across repaints.
  const fillCapLink = (html) => {
    const sel = $('#cap-link');
    if (sel.dataset.html === html) return;
    const keep = sel.value;
    sel.innerHTML = html;
    sel.dataset.html = html;
    sel.value = [...sel.options].some((o) => o.value === keep) ? keep : '';
  };

  const paintCompletion = (html) => {
    const el = $('#completion-sheet');
    if (!el) return;
    const cd = captureDrafts(el);
    el.innerHTML = html;
    el.hidden = !html;
    if (html) restoreDrafts(el, cd);
  };

  const paint = () => {
    const out = renderApp(state);
    const drafts = captureDrafts(viewEl);
    replaceView(viewEl, out.view);
    restoreDrafts(viewEl, drafts);
    paintCompletion(out.completion);
    $('#side-lists').innerHTML = out.side;
    $('#foot').innerHTML = out.foot;
    fillCapLink(out.capLinks);
    $('#period-label').textContent = out.label;
    const todayButton = $('.today-btn');
    todayButton.textContent = state.cursor === state.today ? 'Today' : formatShort(state.cursor);
    todayButton.title = 'Go to today';
    document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === state.view)));
    const target = targetDate();
    $('#qa-day-opt').textContent = `To ${formatShort(target)}`;
    $('#cap-target').textContent = formatShort(target);
    $('.nav-dates').hidden = ['notebook', 'plan', 'goals', 'coach', 'traces', 'settings'].includes(state.view);
  };
  const setStateSilent = (patch) => { state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }; };
  const setState = (patch) => { setStateSilent(patch); paint(); };
  // New tasks and thoughts go to the selected day in Day view, otherwise today.
  const targetDate = () => (state.view === 'day' ? state.cursor : state.today);

  const toast = createToast($('#toast'));
  const actions = createActions({ getState, setState, setStateSilent, getStore: () => store, toast, makeId, now });
  const dialogs = createDialogs({ getState, actions });
  const planDeps = { getState, setState, put: actions.put, putIf: actions.putIf, remove: actions.remove, toast, makeId, now, llm: createLlmClient(), clock: () => performance.now() };
  const week = createWeekEditActions(planDeps);
  // Accepting a roadmap hands over to Plan: the next 7 days are arranged from the new week targets (T7).
  const afterRoadmap = () => {
    setState((s) => ({ view: 'plan', roadmapRound: s.roadmapRound + 1 }));
    history.replaceState(null, '', '#plan');
    plan.arrange(state.planModel, state.planCap);
  };
  const reloadAfterWipe = () => {
    history.replaceState({ wiped: true }, '', '#settings');
    location.reload();
  };
  const plan = { ...createPlanActions({ ...planDeps, forgetPursuit: week.forgetPursuit }), ...createArrangeActions(planDeps), week,
    settings: createSettingsActions({ ...planDeps, api: settingsApi, reload: reloadAfterWipe }),
    roadmap: createRoadmapActions({ ...planDeps, afterAccept: afterRoadmap }),
    io: createPlanIoActions({ ...planDeps, download: downloadText, planApi, refresh: (names) => store?.refresh?.(names) }),
    traces: createTracesActions({ getState, setState, toast, api: tracesApi }), coach: createCoachActions({ ...planDeps, withProposalLock: createCoachLock(navigator.locks) }), briefs: createBriefActions(planDeps), reflect: { ...createReflectActions(planDeps), refresh: () => store?.refresh?.(['reviews']) } };
  const copyJson = async () => {
    const data = Object.fromEntries(COLLECTIONS.map((c) => [c, state[c]]));
    try {
      await navigator.clipboard.writeText(JSON.stringify({ exportedAt: now(), ...data }, null, 2));
      toast('All data copied as JSON.');
    } catch { toast('Copy was blocked by the browser.'); }
  };

  const subscribe = (note) => {
    const timer = setTimeout(() => {
      if (state.loaded.length < COLLECTIONS.length) setState({ store: { ...state.store, note: 'Still reaching your saved data… changes may not show yet.' } });
    }, 10000);
    COLLECTIONS.forEach((name) => store.subscribe(name, (docs, fromCache) => {
      const loaded = fromCache || state.loaded.includes(name) ? state.loaded : [...state.loaded, name];
      if (loaded.length === COLLECTIONS.length) clearTimeout(timer);
      const first = loaded.length === COLLECTIONS.length && state.loaded.length < COLLECTIONS.length;
      const cap = name === 'availability' ? capOf(docs) : null; // the saved "Max hours a day" (T7 grade S4)
      const prefs = name === 'settings' ? settingsPatch(docs) : {};
      setState({ [name]: docs, ...prefs, loaded, store: { kind: store.kind, note }, ...(cap ? { planCap: cap } : {}) });
      if (first && history.state?.wiped) {
        history.replaceState(null, '', '#settings');
        toast('Planner cleared. A copy is saved in data/trash/.');
      } else if (first) { actions.materializeRecurrences(); plan.briefs.runDue(); } // proactive briefs (T14) + rolling recurring tasks
    }, () => setState({ store: { kind: 'error', note: 'Lost the connection to your saved data. Reload to try again.' } })));
  };

  let ai = null;
  const aiProxy = { run: () => ai?.run(), stop: () => ai?.stop() };

  const boot = async () => {
    paint();
    openSample().then((sample) => {
      if (!sample) return;
      ai = createAi({ getState, setState, sample });
      setState({ aiAvailable: true });
    });
    const opened = await openStore();
    store = opened.store;
    setState({ store: { kind: store.kind, note: opened.note } });
    subscribe(opened.note);
    if (state.view === 'settings') plan.settings.load();
    if (state.view === 'traces') plan.traces.load();
  };

  bindEvents({ getState, setState, setStateSilent, actions, dialogs, plan, ai: aiProxy, copyJson, targetDate, toast });
  // Proposal blocks (data-item="wp:<index>") are edits to the proposed week, not task items.
  // A proposal block only lands on a grid cell (T6 grade S1); any other zone (the Inbox, a day card) is ignored.
  const onDrop = (id, zone) => (id.startsWith('wp:') ? zone.kind === 'wp' && plan.week.move(Number(id.slice(3)), zone) : actions.drop(id, zone));
  enableDrag(document.body, { onDrop });
  enableGridKeys(document.body, plan.week);
  enableResize(document.body, { onResize: (id, hours) => actions.resize(id, hours) });
  setInterval(() => {
    const t = todayKey();
    const h = new Date().getHours();
    if (t !== state.today || h !== state.nowHour) { setState({ today: t, nowHour: h }); plan.briefs.runDue(); }
  }, 60000);
  // Another tab (or the CLI) may have written a brief this tab only saw pending: re-read briefs when the tab comes back.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) store?.refresh?.(['briefs', 'settings', 'reviews']); });
  boot();
}
