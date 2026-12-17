// Breakdown grader (T10, deterministic): the goals the text names, with the asks it states (target, weekly budget) kept;
// every month inside its goal's range; every roadmap line mapped to a milestone or pursuit; a roadmap that cannot fit is
// reported (asks kept and a budget check red), one that fits passes every check.
import { parseBreakdown } from '../../js/lib/roadmap-prompt.js';
import { recompute } from '../../js/lib/roadmap-edit.js';
import { validateRoadmap } from '../../js/lib/roadmap.js';

const lower = (s) => String(s ?? '').toLowerCase();
const goalOf = (tree, g) => tree.goals.find((x) => g.match.some((k) => lower(x.title).includes(lower(k))));
const titles = (tree) => [...tree.milestones, ...tree.pursuits].map((r) => lower(r.title));
const SHORT = ['goal_over_budget', 'month_over_budget', 'month_over_capacity', 'week_over_capacity', 'target_short'];

const goalChecks = (tree, g) => {
  const x = goalOf(tree, g);
  if (!x) return [[`${g.match[0]}: found`, false]];
  const months = tree.milestones.filter((m) => m.goalKey === x.key).map((m) => m.month);
  return [[`${g.match[0]}: target ${g.targetDate}`, x.targetDate === g.targetDate], [`${g.match[0]}: ${g.weeklyBudgetHours}h/week`, x.weeklyBudgetHours === g.weeklyBudgetHours],
    [`${g.match[0]}: months in ${g.from}..${g.to}`, months.length > 0 && months.every((m) => m >= g.from && m <= g.to)]];
};

export const treeOf = (json, c) => recompute(parseBreakdown(json, { text: c.input.text, today: c.input.ctx.today }).tree, c.input.ctx);

export const gradeBreakdown = (c, json) => {
  if (!Array.isArray(json?.goals)) return { pass: false, checks: [['json is {goals, milestones, pursuits}', false]], json: false };
  const tree = treeOf(json, c);
  const v = validateRoadmap(tree, c.input.ctx);
  const all = titles(tree);
  const checks = [
    ...(c.expect.goals.length ? [[`${c.expect.goals.length} goal(s)`, tree.goals.length === c.expect.goals.length]] : [['at least one goal', tree.goals.length > 0]]),
    ...c.expect.goals.flatMap((g) => goalChecks(tree, g)),
    ...c.expect.lines.map((keys) => [`line “${keys[0]}” mapped`, keys.some((k) => all.some((t) => t.includes(lower(k))))]),
    ['complete (no shape errors)', !v.some((x) => x.code === 'shape')],
    c.expect.infeasible ? ['shortfall reported, not hidden', v.some((x) => SHORT.includes(x.code))] : ['fits every check', v.length === 0],
  ];
  return { pass: checks.every(([, ok]) => ok), checks, codes: [...new Set(v.map((x) => x.code))], json: true };
};
