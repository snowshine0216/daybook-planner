// Coach context (pure, T12): the only data the coach model sees. Goals with pace in real hours, pursuits, tasks from 7 days
// back to 7 days ahead plus the inbox and overdue ones. Note text only when the user opted in (SPEC D4, default off).
// Hour names mean one thing each (T12 grade S1): effortHours = total planned effort, scheduledHours = open blocks on the
// calendar, expectedHours = where the pace should be by today.
import { addDays } from './dates.js';
import { goalProgress, paceLabel } from './progress.js';
import { pursuitProgress } from './pursuits.js';
import { kindOf, linkValue } from './notebook.js';
import { itemStartMin, itemDurationMin, formatMin } from './time.js';

const MAX_TASKS = 150;
const MAX_NOTES = 40;
const clip = (s, n) => (String(s ?? '').length > n ? `${String(s).slice(0, n)}…` : String(s ?? ''));

const goalRow = (g, data, pace) => {
  const p = goalProgress(g, data, pace);
  return { id: g.id, title: g.title, startDate: g.startDate, targetDate: g.targetDate, weeklyBudgetHours: g.weeklyBudgetHours,
    doneHours: p.done, expectedHours: p.expected, effortHours: p.planned, remainingHours: p.remaining, pace: paceLabel(p) };
};

const pursuitRow = (p, items) => {
  const pr = pursuitProgress(p, items);
  return { id: p.id, title: p.title, goalId: p.goalId ?? null, kind: p.kind,
    ...(p.scheduleType === 'recurring' ? { scheduleType: 'recurring', recurrence: p.recurrence } : {}),
    effortHours: p.effortHours, doneHours: pr.done,
    scheduledHours: pr.planned, remainingHours: pr.remaining, deadline: p.deadline, status: p.status };
};

const taskRow = (i, today) => {
  const sm = itemStartMin(i);
  const dm = itemDurationMin(i);
  return { id: i.id, title: clip(i.title, 140), date: i.date, slot: i.slot, hours: i.hours,
    ...(sm !== null && (sm % 60 !== 0 || dm % 60 !== 0) ? { time: formatMin(sm), startMin: sm, durationMin: dm } : {}),
    status: i.status, category: i.category,
    pursuitId: i.pursuitId ?? null, ...(i.pinned ? { pinned: true } : {}), ...(i.date && i.date < today && i.status !== 'done' ? { overdue: true } : {}),
    ...(i.defers?.length ? { deferrals: i.defers.length, lastDeferReason: clip(i.defers.at(-1).reason, 120) } : {}) };
};

const inWindow = (i, today) => {
  if (!i.date) return i.status !== 'done';
  if (i.date < today && i.status !== 'done') return true;
  return i.date >= addDays(today, -7) && i.date <= addDays(today, 7);
};

const noteRow = (n) => ({ date: n.date, kind: kindOf(n), text: clip(n.text, 300), link: linkValue(n.link) || null });

// data: the app collections; pace: roadmapCtx (today, nowHour, availability, cap, committed); notesOptIn: D4.
export const buildCoachContext = (data, pace, { notesOptIn = false } = {}) => {
  const { today } = pace;
  const tasks = data.items.filter((i) => inWindow(i, today))
    .toSorted((a, b) => String(a.date ?? '9').localeCompare(String(b.date ?? '9')) || (a.slot ?? 99) - (b.slot ?? 99));
  return {
    today, nowHour: pace.nowHour,
    goals: data.goals.filter((g) => g.kind === 'outcome').map((g) => goalRow(g, data, pace)),
    pursuits: data.pursuits.filter((p) => p.status === 'active').map((p) => pursuitRow(p, data.items)),
    tasks: tasks.slice(0, MAX_TASKS).map((i) => taskRow(i, today)),
    notesShared: Boolean(notesOptIn),
    ...(notesOptIn ? { notes: data.notes.toSorted((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, MAX_NOTES).map(noteRow) } : {}),
  };
};
