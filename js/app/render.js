import { settingsView } from '../views/settings.js';
// Pure composition: app state -> strings for each region of the page.
import { periodRange } from '../lib/dates.js';
import { formatLong, formatRange } from '../lib/format.js';
import { overdueItems, inboxItems } from '../lib/model.js';
import { notesBetween, onThisDay, recall } from '../lib/notes.js';
import { periodStats, dailySeries } from '../lib/stats.js';
import { dayView } from '../views/day.js';
import { weekView } from '../views/week.js';
import { monthView } from '../views/month.js';
import { notebookView } from '../views/notebook.js';
import { noteCtx, linkOptions } from '../views/thoughts.js';
import { reviewView } from '../views/review.js';
import { planView } from '../views/plan.js';
import { goalsView } from '../views/goals-view.js';
import { tracesView } from '../views/traces.js';
import { coachView } from '../views/coach.js';
import { overviewView } from '../views/overview.js';
import { briefsView } from '../views/briefs.js';
import { briefsFor } from '../lib/briefs.js';
import { currentChat } from './coach-actions.js';
import { roadmapCtx } from './roadmap-actions.js';
import { sideLists, footView, loadingView } from '../views/chrome.js';
import { completedSummariesIn } from '../lib/completion.js';
import { completionSheetView } from '../views/completion.js';
import { dueExperimentFor, periodExperiments, previousPeriodMethod, weeklyLessonsInMonth } from '../lib/practice.js';
import { gridTemplateFrom } from '../lib/reflect-grid.js';
import { toKey } from '../lib/dates.js';
import { dirtyOf, pendingCompletionIds } from '../lib/drafts.js';

const localDateOf = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : toKey(d);
};

export const reviewRange = (s) => periodRange(s.reviewKind, s.cursor);

const dayContextTasks = (items, range, completedSummaries) => {
  const byId = new Map();
  for (const c of completedSummaries) byId.set(c.item.id, c.item);
  for (const i of items) if (i.date === range.start && !byId.has(i.id)) byId.set(i.id, i);
  return [...byId.values()];
};

const reflectExtras = (s, range, completedSummaries) => ({
  reflectMode: s.reflectMode ?? 'quick',
  dayTasks: range.kind === 'day' ? dayContextTasks(s.items, range, completedSummaries) : [],
  dueExperiment: range.kind === 'day' ? dueExperimentFor(s.reviews, range.start) : null,
  tipState: s.reflectTip ?? { open: false, groupId: 'judge', index: 0 },
  gridTemplate: gridTemplateFrom(s.settings),
  selectedCellId: s.reflectGridCell ?? 'c1',
  experiments: range.kind !== 'day' ? periodExperiments(s.reviews, range) : [],
  previousMethod: range.kind !== 'day' ? previousPeriodMethod(s.reviews, range) : null,
  weeklyLinksList: range.kind === 'month' ? weeklyLessonsInMonth(s.reviews, range) : [],
  status: s.reflectStatus?.[range.id] ?? null,
  drafts: s.drafts ?? {},
});

export const reviewModel = (s) => {
  const range = reviewRange(s);
  const completedSummaries = completedSummariesIn(s.items, range, localDateOf);
  return {
    range, today: s.today, stats: periodStats(s.items, range), completedSummaries,
    series: dailySeries(s.items, range), notes: notesBetween(s.notes, range),
    review: s.reviews.find((r) => r.id === range.id) ?? null,
    ai: s.ai?.rangeId === range.id ? s.ai : null, aiAvailable: s.aiAvailable,
    editingNote: s.editingNote, noteCtx: noteCtx(s),
    recallQuery: s.recallQuery, recallResults: recall(s.recallQuery, s), past: onThisDay(s.notes, s.today),
    ...reflectExtras(s, range, completedSummaries),
  };
};

export const periodLabel = (s) => {
  if (s.view === 'settings') return 'Settings';
  if (s.view === 'week') return formatRange(periodRange('week', s.cursor));
  if (s.view === 'month') return formatRange(periodRange('month', s.cursor));
  if (s.view === 'notebook') return 'Thoughts, learnings and questions';
  if (s.view === 'plan') return 'Goals and pursuits';
  if (s.view === 'goals') return 'Goals and roadmap';
  if (s.view === 'traces') return 'LLM calls: time, cost and what went wrong';
  if (s.view === 'coach') return 'Ask, get a proposal, apply it';
  if (s.view === 'overview') return 'Everything at a glance: goals, tasks and notes';
  if (s.view === 'review') return `Review of ${formatRange(reviewRange(s))}`;
  return formatLong(s.cursor);
};

const renderDay = (s, common) => {
  const isEmpty = ['items', 'notes'].every((n) => s.loaded.includes(n)) && s.items.length === 0 && s.notes.length === 0;
  const briefs = s.cursor === s.today ? briefsView({ briefs: briefsFor(s.briefs, s.today), running: s.briefRunning ?? {}, today: s.today, busy: s.briefBusy ?? {} }) : '';
  const dueExperiment = s.cursor === s.today ? dueExperimentFor(s.reviews, s.today) : null;
  return briefs + dayView({ ...common, notes: s.notes, nowHour: s.nowHour, isEmpty, editingNote: s.editingNote, ctx: noteCtx(s), displayHours: s.displayHours, dueExperiment });
};

// Mount model pickers after defaults arrive so draft restoration cannot overwrite a saved model.
const awaitingPrefs = (s) => s.store.kind === 'server' && ['plan', 'goals', 'coach'].includes(s.view) && !s.loaded.includes('settings');

const mainView = (s) => {
  if (s.store.kind === 'connecting' || awaitingPrefs(s)) return loadingView('Opening your planner…');
  if (s.view === 'settings') return settingsView(s);
  const common = { key: s.cursor, items: s.items, goals: s.goals, today: s.today };
  if (s.view === 'week') return weekView(common);
  if (s.view === 'month') return monthView(common);
  if (s.view === 'notebook') return notebookView({ notes: s.notes, editingNote: s.editingNote, data: s, ctx: noteCtx(s),
    filters: { query: s.noteQuery, tag: s.noteTag, kind: s.noteKind, link: s.noteLink } });
  if (s.view === 'review') return reviewView(reviewModel(s));
  if (s.view === 'plan') return planView({ pursuits: s.pursuits, items: s.items, intake: s.intake, intakeModel: s.intakeModel, editingPursuit: s.editingPursuit,
    arrangement: s.arrangement, planModel: s.planModel, planCap: s.planCap, intakeRound: s.intakeRound, today: s.today, nowHour: s.nowHour,
    availability: s.availability, freeEditorOpen: s.freeEditorOpen, displayHours: s.displayHours, editingFreeRange: s.editingFreeRange });
  if (s.view === 'coach') return coachView({ chat: currentChat(s), chats: s.chats, coach: s.coach, model: s.coachModel, items: s.items, notesShared: s.notesOptIn === true });
  if (s.view === 'overview') return overviewView({ data: s, ctx: roadmapCtx(s), today: s.today,
    filters: { query: s.ovQuery, status: s.ovStatus, goal: s.ovGoal, when: s.ovWhen } });
  if (s.view === 'traces') return tracesView({ traces: s.traces, filters: s.traceFilters, open: s.traceOpen, status: s.tracesStatus === 'ready' ? 'ready' : 'loading', today: s.today });
  if (s.view === 'goals') return goalsView({ goals: s.goals, milestones: s.milestones, pursuits: s.pursuits, items: s.items, weekTargets: s.weekTargets,
    roadmap: s.roadmap, roadmapModel: s.roadmapModel, rmZoom: s.rmZoom, round: s.roadmapRound, ctx: roadmapCtx(s), planImport: s.planImport, notes: s.notes });
  return renderDay(s, common);
};

const renderCompletion = (s) => {
  const p = s.completionPrompt;
  const item = p ? s.items.find((i) => i.id === p.id) : null;
  if (!item) return '';
  const draft = dirtyOf(s.drafts, `comp:${item.id}`) ?? p.draft;
  const otherDrafts = pendingCompletionIds(s.drafts, item.id)
    .map((id) => s.items.find((i) => i.id === id))
    .filter(Boolean);
  return completionSheetView({ item, draft, error: p.error, busy: p.busy, otherDrafts });
};

export const renderApp = (s) => ({
  label: periodLabel(s),
  view: mainView(s),
  completion: renderCompletion(s),
  side: s.store.kind === 'connecting' ? '' : sideLists({ overdue: overdueItems(s.items, s.today), inbox: inboxItems(s.items) }),
  // New notes go to the selected day in Day view, otherwise today (same rule as app.js targetDate).
  capLinks: linkOptions(noteCtx(s).targets(s.view === 'day' ? s.cursor : s.today), ''),
  foot: footView({ store: s.store, readOnly: s.readOnly, hasSamples: s.items.some((i) => i.sample) || s.notes.some((n) => n.sample) }),
});
