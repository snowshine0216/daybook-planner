// Goal progress and pace (pure, T7, SPEC §6 Tracking). done = done hours of linked blocks; expected = week targets of past
// weeks + this week pro rata; on track (done ≥ 90% of expected), behind N h, or at risk (effort left > time left before target).
import { weekday, daysBetween, addDays } from './dates.js';
import { weekKeyOf, weekCapacity } from './roadmap-weeks.js';

const one = (n) => Math.round(n * 10) / 10;
const sumHours = (list) => list.reduce((a, x) => a + (Number(x.hours) || 0), 0);

const plannedEffort = (goal, data) => data.milestones.filter((m) => m.goalId === goal.id).reduce((a, m) => {
  const own = data.pursuits.filter((p) => p.milestoneId === m.id);
  return a + (own.length ? own.reduce((s, p) => s + p.effortHours, 0) : m.effortHours);
}, 0);

const expectedBy = (ids, targets, today) => {
  const week = weekKeyOf(today);
  const mine = targets.filter((t) => ids.has(t.pursuitId));
  return one(sumHours(mine.filter((t) => t.weekKey < week)) + (sumHours(mine.filter((t) => t.weekKey === week)) * (weekday(today) + 1)) / 7);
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
  const base = { done, planned, expected: expectedBy(ids, data.weekTargets, ctx.today), remaining: Math.max(0, one(planned - done)), timeLeft: timeLeft(goal, ctx) };
  return { ...base, ...statusOf(base) };
};

export const paceLabel = (p) => (p.status === 'at_risk' ? `at risk: ${p.remaining}h left, about ${p.timeLeft}h of time before the target`
  : p.status === 'behind' ? `behind ${p.behind}h` : 'on track');
