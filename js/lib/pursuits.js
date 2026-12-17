// Pursuits (pure): one-off goals (effort + deadline) OR recurring habits (daily/weekdays/days/weekly + sessionMinutes).
// Progress comes from linked task items (item.pursuitId); nothing is counted twice.
import { validDate } from './dates-check.js';
import { startOfWeek, addDays } from './dates.js';
import { itemStartMin, itemEndMin, itemDurationMin, minToHours, SNAP_MIN } from './time.js';

export const KINDS = Object.freeze(['book', 'course', 'video', 'skill', 'project', 'practice', 'other']);
export const CADENCES = Object.freeze(['daily', 'weekdays', 'days', 'weekly']);

const clampInt = (n, lo, hi, fallback) => {
  const x = Math.round(Number(n));
  return Number.isFinite(x) ? Math.min(Math.max(x, lo), hi) : fallback;
};
const strings = (list) => [...new Set((Array.isArray(list) ? list : []).filter((s) => typeof s === 'string').map((s) => s.trim()).filter(Boolean))];
const dow = (d) => new Date(`${d}T12:00:00Z`).getUTCDay();

const snapSession = (min) => Math.min(720, Math.max(SNAP_MIN, Math.round(clampInt(min, SNAP_MIN, 720, 30) / SNAP_MIN) * SNAP_MIN));

const normalizeRecurrence = (raw) => {
  const r = raw ?? {};
  const cadence = CADENCES.includes(r.cadence) ? r.cadence : 'daily';
  const sessionMinutes = snapSession(r.sessionMinutes ?? (Number(r.sessionHours) ? Number(r.sessionHours) * 60 : 30));
  const days = cadence === 'days'
    ? [...new Set((Array.isArray(r.days) ? r.days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
    : undefined;
  const timesPerWeek = cadence === 'weekly' ? clampInt(r.timesPerWeek, 1, 7, 3) : undefined;
  return { cadence, sessionMinutes, ...(days ? { days } : {}), ...(timesPerWeek ? { timesPerWeek } : {}) };
};

const sessions = (f) => {
  const min = clampInt(f.minSession, 1, 12, 1);
  return { minSession: min, maxSession: Math.max(min, clampInt(f.maxSession, 1, 12, 2)) };
};

export const normalizePursuit = (f) => {
  const recurring = f.scheduleType === 'recurring';
  const rec = recurring ? normalizeRecurrence(f.recurrence) : null;
  return {
    kind: KINDS.includes(f.kind) ? f.kind : 'other',
    title: String(f.title ?? '').trim().slice(0, 200),
    ...(rec ? { scheduleType: 'recurring', recurrence: rec } : {}),
    effortHours: recurring ? minToHours(rec.sessionMinutes) : clampInt(f.effortHours, 1, 1000, 1),
    deadline: validDate(f.deadline) ? f.deadline : null,
    ...sessions(f),
    resources: strings(f.resources),
    prerequisites: strings(f.prerequisites),
    goalId: f.goalId ?? null,
    milestoneId: f.milestoneId ?? null,
    notes: String(f.notes ?? '').slice(0, 2000),
  };
};

export const newPursuit = (fields, now, id) => ({
  id, ...normalizePursuit(fields), status: 'active', pinned: Boolean(fields.pinned), createdAt: now, updatedAt: now,
});

export const editPursuit = (p, patch, now) => ({ ...p, ...normalizePursuit({ ...p, ...patch }), updatedAt: now });

export const pursuitProblems = (p, today = null) => {
  const rec = p.scheduleType === 'recurring';
  return [
    ...(p.title ? [] : ['title is empty']),
    ...(!rec && !p.deadline ? ['deadline is missing'] : []),
    ...(today && p.deadline && p.deadline < today ? ['deadline is in the past'] : []),
    ...(rec && p.recurrence?.cadence === 'days' && !(p.recurrence.days?.length) ? ['choose at least one day of the week'] : []),
  ];
};

const hoursOf = (list) => Math.round(list.reduce((a, i) => a + itemDurationMin(i), 0) / 6) / 10;

const matchesCadence = (r, date) => {
  const d = dow(date);
  if (r.cadence === 'daily') return true;
  if (r.cadence === 'weekdays') return d >= 1 && d <= 5;
  if (r.cadence === 'days') return (r.days ?? []).includes(d);
  return true;
};

const targetWeeklySessions = (r) => {
  if (r.cadence === 'daily') return 7;
  if (r.cadence === 'weekdays') return 5;
  if (r.cadence === 'days') return (r.days ?? []).length || 1;
  return r.timesPerWeek ?? 3;
};

export const pursuitProgress = (p, items, today = null) => {
  const linked = items.filter((i) => i.pursuitId === p.id);
  if (p.scheduleType === 'recurring') {
    const mon = today ? startOfWeek(today) : null;
    const sun = mon ? addDays(mon, 6) : null;
    const scoped = mon ? linked.filter((i) => i.date && i.date >= mon && i.date <= sun) : linked;
    const sessionsDone = scoped.filter((i) => i.status === 'done').length;
    const sessionsPlanned = scoped.filter((i) => i.status !== 'done' && i.date).length;
    const targetSessions = targetWeeklySessions(p.recurrence ?? { cadence: 'daily' });
    return { done: hoursOf(scoped.filter((i) => i.status === 'done')), planned: hoursOf(scoped.filter((i) => i.status !== 'done' && i.date)),
      remaining: 0, pct: Math.min(100, Math.round((sessionsDone / targetSessions) * 100)), recurring: true, sessionsDone, sessionsPlanned, targetSessions };
  }
  const done = hoursOf(linked.filter((i) => i.status === 'done'));
  const planned = hoursOf(linked.filter((i) => i.status !== 'done' && i.date));
  return { done, planned, remaining: Math.max(0, Math.round((p.effortHours - done) * 10) / 10), pct: Math.min(100, Math.round((done / p.effortHours) * 100)) };
};

export const stillAhead = (i, today, nowHour = null) => i.date > today
  || (i.date === today && (nowHour === null || itemStartMin(i) === null || itemEndMin(i) > nowHour * 60));

const toPlace = (p, items, today, nowHour) => {
  const planned = today ? hoursOf(items.filter((i) => i.pursuitId === p.id && i.status !== 'done' && i.date && stillAhead(i, today, nowHour))) : 0;
  return Math.max(0, Math.round(pursuitProgress(p, items).remaining - planned));
};

export const overduePursuits = (pursuits, items, today) => pursuits
  .filter((p) => p.status === 'active' && p.scheduleType !== 'recurring' && p.deadline && p.deadline < today)
  .map((p) => ({ id: p.id, title: p.title, deadline: p.deadline, remaining: pursuitProgress(p, items).remaining }))
  .filter((p) => p.remaining > 0);

const recurringEntry = (p, items, dates) => {
  const r = p.recurrence ?? { cadence: 'daily', sessionMinutes: 30 };
  const placedDates = new Set(items.filter((i) => i.pursuitId === p.id && i.date).map((i) => i.date));
  const open = dates.filter((d) => (!p.deadline || d <= p.deadline) && !placedDates.has(d) && matchesCadence(r, d));
  if (!open.length) return null;
  if (r.cadence === 'weekly') {
    const mon = startOfWeek(dates[0]);
    const doneOrPlaced = items.filter((i) => i.pursuitId === p.id && i.date && i.date >= mon && i.date <= dates.at(-1)).length;
    const need = Math.max(0, (r.timesPerWeek ?? 3) - doneOrPlaced);
    return need ? { id: p.id, title: p.title, scheduleType: 'recurring', cadence: 'weekly', sessionMinutes: r.sessionMinutes, timesPerWeek: Math.min(need, open.length), allowedDates: open, ...(p.deadline ? { deadline: p.deadline } : {}) } : null;
  }
  return { id: p.id, title: p.title, scheduleType: 'recurring', cadence: r.cadence, sessionMinutes: r.sessionMinutes, requiredDates: open, ...(p.deadline ? { deadline: p.deadline } : {}) };
};

export const toScheduleInput = (pursuits, items, today = null, nowHour = null, dates = []) => {
  const rec = dates.length ? pursuits.filter((p) => p.status === 'active' && p.scheduleType === 'recurring' && (!today || !p.deadline || p.deadline >= today))
    .map((p) => recurringEntry(p, items, dates)).filter(Boolean) : [];
  const oneOff = pursuits.filter((p) => p.status === 'active' && p.scheduleType !== 'recurring' && p.deadline && (!today || p.deadline >= today) && toPlace(p, items, today, nowHour) > 0);
  const ids = new Set(oneOff.map((p) => p.id));
  const mapped = oneOff.map((p) => {
    const after = p.prerequisites.find((id) => ids.has(id));
    const { id, title, deadline, minSession, maxSession } = p;
    return { id, title, effortHours: toPlace(p, items, today, nowHour), deadline, minSession, maxSession, ...(after ? { after } : {}) };
  });
  return [...rec, ...mapped];
};
