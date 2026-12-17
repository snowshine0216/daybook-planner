// Goal progress and pace (pure, T7, SPEC §6 Tracking). done = done hours of linked blocks; expected = week targets of past
// weeks + this week pro rata (days passed); on track (done ≥ 90% of expected), behind N h, or at risk (effort left > time left before target).
import { weekday, daysBetween, addDays } from './dates.js';
import { weekKeyOf, weekCapacity } from './roadmap-weeks.js';

const one = (n) => Math.round(n * 10) / 10;
const sumHours = (list) => list.reduce((a, x) => a + (Number(x.hours) || 0), 0);

const plannedEffort = (goal, data) => data.milestones.filter((m) => m.goalId === goal.id).reduce((a, m) => {
  const own = data.pursuits.filter((p) => p.milestoneId === m.id);
  return a + (own.length ? own.reduce((s, p) => s + p.effortHours, 0) : m.effortHours);
}, 0);

// This week counts pro rata by the days already passed, from Monday or the goal's start (a goal accepted today expects 0).
const passedShare = (today, start) => {
  const monday = addDays(today, -weekday(today));
  const from = start > monday ? start : monday;
  return from > today ? 0 : daysBetween(from, today) / (daysBetween(from, addDays(monday, 6)) + 1);
};
const expectedBy = (ids, targets, today, start) => {
  const week = weekKeyOf(today);
  const mine = targets.filter((t) => ids.has(t.pursuitId));
  return one(sumHours(mine.filter((t) => t.weekKey < week)) + sumHours(mine.filter((t) => t.weekKey === week)) * passedShare(today, start));
};

// Time left = the smaller of the weekly budget and a full week's free time, times the weeks to the target.
const timeLeft = (goal, ctx) => {
  const weeks = Math.max(0, daysBetween(ctx.today, goal.targetDate) + 1) / 7;
  return Math.floor(Math.min(goal.weeklyBudgetHours, weekCapacity(ctx, weekKeyOf(addDays(ctx.today, 7)))) * weeks);
};

const statusOf = (p) => {
  if (p.remaining > p.timeLeft) return { status: 'at_risk', behind: 0 };
  return p.done >= 0.9 * p.expected ? { status: 'on_track', behind: 0 } : { status: 'behind', behind: Math.max(1, Math.round(p.expected - p.done)) };
};

export const goalProgress = (goal, data, ctx) => {
  const ids = new Set(data.pursuits.filter((p) => p.goalId === goal.id).map((p) => p.id));
  const done = one(sumHours(data.items.filter((i) => ids.has(i.pursuitId) && i.status === 'done')));
  const planned = plannedEffort(goal, data);
  const base = { done, planned, expected: expectedBy(ids, data.weekTargets, ctx.today, goal.startDate), remaining: Math.max(0, one(planned - done)), timeLeft: timeLeft(goal, ctx) };
  return { ...base, ...statusOf(base) };
};

export const paceLabel = (p) => (p.status === 'at_risk' ? `at risk: ${p.remaining}h left, about ${p.timeLeft}h of time before the target`
  : p.status === 'behind' ? `behind ${p.behind}h` : 'on track');

// Burn-up per month from the goal's start to its target: planned = Σ milestone effort so far, done = Σ done hours so far.
const months = (from, to) => {
  const [y, m] = from.split('-').map(Number);
  const n = (Number(to.slice(0, 4)) - y) * 12 + Number(to.slice(5, 7)) - m + 1;
  return Array.from({ length: Math.max(0, n) }, (_, i) => { const k = m - 1 + i; return `${y + Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`; });
};

export const burnup = (goal, data, ctx) => {
  const ids = new Set(data.pursuits.filter((p) => p.goalId === goal.id).map((p) => p.id));
  const doneItems = data.items.filter((i) => ids.has(i.pursuitId) && i.status === 'done' && i.date);
  const ms = data.milestones.filter((m) => m.goalId === goal.id);
  return months(goal.startDate.slice(0, 7), goal.targetDate.slice(0, 7)).map((month) => ({
    month,
    planned: ms.filter((m) => m.month <= month).reduce((a, m) => a + plannedEffort(goal, { ...data, milestones: [m] }), 0),
    done: month > ctx.today.slice(0, 7) ? null : one(sumHours(doneItems.filter((i) => i.date.slice(0, 7) <= month))),
  }));
};

// A milestone (T7 grade S7): done hours of blocks linked to its pursuits, its effort, and the user's doneWhen box.
export const milestoneProgress = (m, data) => {
  const ids = new Set(data.pursuits.filter((p) => p.milestoneId === m.id).map((p) => p.id));
  return { done: one(sumHours(data.items.filter((i) => ids.has(i.pursuitId) && i.status === 'done'))), effort: m.effortHours, checked: m.status === 'done' };
};
