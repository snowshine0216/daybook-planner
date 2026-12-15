// Roadmap validator (pure, T7): goal → month → week checks of a breakdown tree against budgets and free time (SPEC §6).
// Violations: {code, message, path: {goal?, milestone?, pursuit?, month?, week?}}. The LLM proposes; this decides.
import { daysInMonth, daysBetween } from './dates.js';
import { weekFree as freeIn, horizonEnd, weekKeyOf } from './roadmap-weeks.js';
import { shapeErrors } from './roadmap-shape.js';
import { milestoneEffort, monthLoads } from './roadmap-load.js';

const v = (code, message, path) => ({ code, message, path });
const fix1 = (n) => Number(n.toFixed(1));
const up1 = (n) => Math.ceil(n * 10 - 1e-9) / 10;
const inverted = (g) => g.targetDate < g.startDate;
const monthEnd = (month) => `${month}-${String(daysInMonth(`${month}-01`)).padStart(2, '0')}`;
const later = (a, b) => (a > b ? a : b);
const earlier = (a, b) => (a < b ? a : b);
const span = (from, to) => (from > to ? 0 : daysBetween(from, to) + 1);

const goalOf = (tree, m) => tree.goals.find((g) => g.key === m.goalKey);
const from = (g, ctx) => later(g.startDate, ctx.today);
// Weeks the goal can still work in a month: days of that month inside [max(start, today), target] / 7.
export const weeksIn = (g, ctx, month) => span(later(from(g, ctx), `${month}-01`), earlier(g.targetDate, monthEnd(month))) / 7;

const goalDates = (tree) => tree.goals.filter((g) => g.targetDate < g.startDate)
  .map((g) => v('goal_dates', `${g.title}: target ${g.targetDate} is before start ${g.startDate}`, { goal: g.key }));

const goalBudget = (tree, ctx) => tree.goals.filter((g) => !inverted(g)).flatMap((g) => {
  const total = tree.milestones.filter((m) => m.goalKey === g.key).reduce((a, m) => a + milestoneEffort(tree, m), 0);
  const weeks = span(from(g, ctx), g.targetDate) / 7;
  if (total <= g.weeklyBudgetHours * weeks) return [];
  return [v('goal_over_budget', `${g.title}: ${total}h needs ${fix1(total / Math.max(weeks, 1 / 7))}h/week until ${g.targetDate}, budget is ${g.weeklyBudgetHours}h/week. Fix: extend the date, cut scope, or raise the budget.`, { goal: g.key })];
});

const monthOutside = (tree, ctx) => tree.milestones.flatMap((m) => {
  const g = goalOf(tree, m);
  if (m.month < g.startDate.slice(0, 7) || m.month > g.targetDate.slice(0, 7)) return [v('month_outside', `${g.title} · ${m.month}: outside the goal's dates (${g.startDate} → ${g.targetDate})`, { goal: g.key, milestone: m.key })];
  return monthEnd(m.month) < ctx.today ? [v('month_outside', `${g.title} · ${m.month}: this month is over`, { goal: g.key, milestone: m.key })] : [];
});

const monthBudget = (tree, ctx) => tree.milestones.flatMap((m) => {
  const g = goalOf(tree, m);
  const [effort, weeks] = [milestoneEffort(tree, m), weeksIn(g, ctx, m.month)];
  if (inverted(g) || weeks <= 0 || effort <= g.weeklyBudgetHours * weeks) return [];
  const over = up1(effort - g.weeklyBudgetHours * weeks);
  return [v('month_over_budget', `${g.title} · ${m.month}: ${effort}h needs ${fix1(effort / weeks)}h/week, budget is ${g.weeklyBudgetHours}h/week (over by ${over}h). Fix: move work to another month, cut scope, or raise the budget.`,
    { goal: g.key, milestone: m.key })];
});

const monthFree = (tree, ctx) => monthLoads(tree, ctx).filter((l) => l.hours > l.free)
  .map((l) => v('month_over_capacity', `${l.month}: ${l.hours}h planned across goals > ${l.free}h free`, { month: l.month }));

const pursuitLate = (tree, ctx) => tree.pursuits.flatMap((p) => {
  const m = tree.milestones.find((x) => x.key === p.milestoneKey);
  const g = goalOf(tree, m);
  const end = earlier(monthEnd(m.month), g.targetDate);
  const path = { goal: g.key, milestone: m.key, pursuit: p.key };
  if (p.deadline < `${m.month}-01`) return [v('pursuit_late', `${p.title}: due ${p.deadline}, before its month (${m.month}) starts`, path)];
  if (p.deadline > end) return [v('pursuit_late', `${p.title}: due ${p.deadline}, after its milestone ends (${end})`, path)];
  return p.deadline < ctx.today ? [v('pursuit_late', `${p.title}: due ${p.deadline}, which is past`, path)] : [];
});

const chainLoops = (tree, p, seen = []) => {
  const next = tree.pursuits.find((q) => q.key === p.after);
  if (!next) return false;
  return seen.includes(next.key) || next.key === p.key ? true : chainLoops(tree, next, [...seen, p.key]);
};
const pursuitAfter = (tree) => tree.pursuits.filter((p) => p.after).flatMap((p) => {
  const pre = tree.pursuits.find((q) => q.key === p.after);
  const path = { pursuit: p.key };
  if (!pre) return [v('pursuit_after', `${p.title}: comes after a pursuit that is not in the plan`, path)];
  if (chainLoops(tree, p)) return [v('pursuit_after', `${p.title}: prerequisites form a loop`, path)];
  return pre.deadline > p.deadline ? [v('pursuit_after', `${p.title}: due ${p.deadline}, before its prerequisite "${pre.title}" (${pre.deadline})`, path)] : [];
});

const weekFree = (tree, ctx) => [...new Set((tree.weekTargets ?? []).map((t) => t.weekKey))].sort().flatMap((week) => {
  const hours = tree.weekTargets.filter((t) => t.weekKey === week).reduce((a, t) => a + t.hours, 0);
  const free = freeIn(ctx, week);
  return hours > free ? [v('week_over_capacity', `${week}: ${hours}h of targets > ${free}h free`, { week })] : [];
});

const targetShort = (tree, ctx) => tree.pursuits.filter((p) => p.deadline >= ctx.today && p.deadline <= horizonEnd(ctx.today)).flatMap((p) => {
  const due = weekKeyOf(p.deadline);
  const hours = (tree.weekTargets ?? []).filter((t) => t.pursuitKey === p.key && t.weekKey <= due).reduce((a, t) => a + t.hours, 0);
  return hours < p.effortHours ? [v('target_short', `${p.title}: weekly targets give ${hours}h before ${p.deadline}, it needs ${p.effortHours}h`, { pursuit: p.key })] : [];
});

const RULES = [goalDates, goalBudget, monthOutside, monthBudget, monthFree, pursuitLate, pursuitAfter, weekFree, targetShort];

export const validateRoadmap = (tree, ctx) => {
  const bad = shapeErrors(tree);
  return bad.length ? bad : RULES.flatMap((rule) => rule(tree, ctx));
};

export { roadmapChecks } from './roadmap-checks.js';
export { milestoneEffort, monthLoads, monthCapacity } from './roadmap-load.js';
