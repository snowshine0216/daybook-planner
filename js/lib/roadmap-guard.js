// Roadmap guard (pure, T7 grade B1). The user is the authority on their own time (D10): a repair may move work between
// months, never change a goal's dates or budget or cut its effort. A goal over its own budget is a shortfall the user
// decides, with concrete options; it never goes to the model.
import { milestoneEffort } from './roadmap-load.js';
import { addDays, daysBetween } from './dates.js';

// Week targets are planned by code and a goal over budget is the user's call; the rest the model may fix.
const MODEL_FIXES = ['shape', 'month_outside', 'month_over_budget', 'month_over_capacity', 'pursuit_late', 'pursuit_after'];
export const repairList = (violations) => {
  const short = new Set(violations.filter((x) => x.code === 'goal_over_budget').map((x) => x.path.goal));
  return violations.filter((x) => MODEL_FIXES.includes(x.code) && !short.has(x.path?.goal));
};

const effortOf = (tree, g) => tree.milestones.filter((m) => m.goalKey === g.key).reduce((a, m) => a + milestoneEffort(tree, m), 0);
const norm = (s) => String(s ?? '').trim().toLowerCase();
const twin = (tree, g) => tree.goals.find((x) => x.key === g.key && norm(x.title) === norm(g.title))
  ?? tree.goals.find((x) => norm(x.title) === norm(g.title)) ?? tree.goals.find((x) => x.key === g.key);

const goalChanges = (before, after, g) => {
  const h = twin(after, g);
  if (!h) return [`${g.title}: dropped`];
  const [e0, e1] = [effortOf(before, g), effortOf(after, h)];
  return [
    g.startDate !== h.startDate && `${g.title}: start ${g.startDate} → ${h.startDate}`,
    g.targetDate !== h.targetDate && `${g.title}: target ${g.targetDate} → ${h.targetDate}`,
    g.weeklyBudgetHours !== h.weeklyBudgetHours && `${g.title}: budget ${g.weeklyBudgetHours} → ${h.weeklyBudgetHours}h/week`,
    e1 < e0 && `${g.title}: effort ${e0}h → ${e1}h`,
  ].filter(Boolean);
};

// Every ask of the first answer that the repaired answer changed, in plain words; [] = the repair kept them all.
export const changedAsks = (before, after) => before.goals.flatMap((g) => goalChanges(before, after, g));

// Options for a goal whose effort does not fit its budget before its target: the date that fits, or the budget that fits.
export const shortfallOptions = (tree, ctx, goalKey) => {
  const g = tree.goals.find((x) => x.key === goalKey);
  if (!g || g.targetDate < g.startDate) return [];
  const from = g.startDate > ctx.today ? g.startDate : ctx.today;
  const [total, weeks] = [effortOf(tree, g), (Math.max(0, daysBetween(from, g.targetDate)) + 1) / 7];
  if (total <= g.weeklyBudgetHours * weeks) return [];
  const date = addDays(from, Math.ceil((total / g.weeklyBudgetHours) * 7) - 1);
  const budget = Math.ceil(total / weeks);
  return [
    { label: `Move the target to ${date}`, kind: 'goals', key: g.key, field: 'targetDate', value: date },
    ...(budget <= 84 ? [{ label: `Raise the budget to ${budget}h/week`, kind: 'goals', key: g.key, field: 'weeklyBudgetHours', value: budget }] : []),
  ];
};
