// Pursuits (pure): a book, course, skill or project you want to work through, with effort and a deadline.
// Progress comes from linked task items (item.pursuitId); nothing is counted twice.
import { validDate } from './schedule-input.js';

export const KINDS = Object.freeze(['book', 'course', 'video', 'skill', 'project', 'practice', 'other']);

const clampInt = (n, lo, hi, fallback) => {
  const x = Math.round(Number(n));
  return Number.isFinite(x) ? Math.min(Math.max(x, lo), hi) : fallback;
};
const strings = (list) => [...new Set((Array.isArray(list) ? list : []).filter((s) => typeof s === 'string').map((s) => s.trim()).filter(Boolean))];

const sessions = (f) => {
  const min = clampInt(f.minSession, 1, 12, 1);
  return { minSession: min, maxSession: Math.max(min, clampInt(f.maxSession, 1, 12, 2)) };
};

export const normalizePursuit = (f) => ({
  kind: KINDS.includes(f.kind) ? f.kind : 'other',
  title: String(f.title ?? '').trim().slice(0, 200),
  effortHours: clampInt(f.effortHours, 1, 1000, 1),
  deadline: validDate(f.deadline) ? f.deadline : null,
  ...sessions(f),
  resources: strings(f.resources),
  prerequisites: strings(f.prerequisites),
  goalId: f.goalId ?? null,
  milestoneId: f.milestoneId ?? null,
  notes: String(f.notes ?? '').slice(0, 2000),
});

export const newPursuit = (fields, now, id) => ({
  id, ...normalizePursuit(fields), status: 'active', pinned: Boolean(fields.pinned), createdAt: now, updatedAt: now,
});

export const editPursuit = (p, patch, now) => ({ ...p, ...normalizePursuit({ ...p, ...patch }), updatedAt: now });

// With `today`, a deadline before today is a problem too (drafts and changed deadlines; old pursuits may be overdue).
export const pursuitProblems = (p, today = null) => [
  ...(p.title ? [] : ['title is empty']),
  ...(p.deadline ? [] : ['deadline is missing']),
  ...(today && p.deadline && p.deadline < today ? ['deadline is in the past'] : []),
];

const hoursOf = (list) => list.reduce((a, i) => a + (Number(i.hours) || 1), 0);

export const pursuitProgress = (p, items) => {
  const linked = items.filter((i) => i.pursuitId === p.id);
  const done = hoursOf(linked.filter((i) => i.status === 'done'));
  const planned = hoursOf(linked.filter((i) => i.status !== 'done' && i.date));
  return { done, planned, remaining: Math.max(0, p.effortHours - done), pct: Math.min(100, Math.round((done / p.effortHours) * 100)) };
};

// An open block still ahead: a later date, or today and not yet over (T5 grade N6). Undated or untimed ones count as ahead.
export const stillAhead = (i, today, nowHour = null) => i.date > today
  || (i.date === today && (nowHour === null || !Number.isInteger(i.slot) || i.slot + (Number(i.hours) || 1) > nowHour));

// Hours still to place: effort minus done, minus open blocks already planned from now on (when `today` is given).
const toPlace = (p, items, today, nowHour) => {
  const planned = today ? hoursOf(items.filter((i) => i.pursuitId === p.id && i.status !== 'done' && i.date && stillAhead(i, today, nowHour))) : 0;
  return Math.max(0, pursuitProgress(p, items).remaining - planned);
};

// Active pursuits past their deadline with hours left: the scheduler skips them, so the UI must say so (T5 grade S3).
export const overduePursuits = (pursuits, items, today) => pursuits
  .filter((p) => p.status === 'active' && p.deadline && p.deadline < today)
  .map((p) => ({ id: p.id, title: p.title, deadline: p.deadline, remaining: pursuitProgress(p, items).remaining }))
  .filter((p) => p.remaining > 0);

// Scheduler pursuits: active, due today or later, with hours left. The scheduler takes one prerequisite (`after`).
export const toScheduleInput = (pursuits, items, today = null, nowHour = null) => {
  const ready = pursuits.filter((p) => p.status === 'active' && p.deadline && (!today || p.deadline >= today) && toPlace(p, items, today, nowHour) > 0);
  const ids = new Set(ready.map((p) => p.id));
  return ready.map((p) => {
    const after = p.prerequisites.find((id) => ids.has(id));
    const { id, title, deadline, minSession, maxSession } = p;
    return { id, title, effortHours: toPlace(p, items, today, nowHour), deadline, minSession, maxSession, ...(after ? { after } : {}) };
  });
};
