// Breakdown job (pure, T7): pasted roadmap → {goals, milestones, pursuits}. The model proposes; validateRoadmap decides.
// Week targets are not asked for: code spreads the effort (roadmap-weeks.js), so the model has less to get wrong.
import { KINDS } from './pursuits.js';
import { honestLinks } from './intake-links.js';
import { horizonEnd, weekFree, weekKeyOf } from './roadmap-weeks.js';
import { addDays, addMonths } from './dates.js';
import { weeksIn } from './roadmap.js';

export const BREAKDOWN_VERSION = 'breakdown@3';
export const REPAIR_VERSION = 'breakdown-repair@2';

const SYSTEM = `You turn a pasted roadmap (one or more goals, Markdown or text, English or Chinese) into a plan.
Levels: goal → monthly milestones → pursuits (concrete things to do: books, courses, videos, skills, projects, practice).
Rules:
- One goal per goal in the text. Never invent goals. Every roadmap line maps to at least one milestone or pursuit.
- Goal: key, title, why, metric, startDate, targetDate (YYYY-MM-DD), weeklyBudgetHours (from the text, else a modest guess).
- Milestone: key, goalKey, month (YYYY-MM), title, doneWhen (how you know it is done), effortHours. One per month per goal at most, inside the goal's dates.
- Create pursuits only for milestones in the current and next month (up to horizonEnd). Later months keep only the milestone and its effortHours.
- Pursuit: key, milestoneKey, kind (${KINDS.join('/')}), title, effortHours, deadline (inside its milestone month), minSession, maxSession (hours, 1-12), resources (links), after (key of a pursuit that must finish first, optional).
- Copy links exactly as written in the text, character for character. Never invent links.
- A milestone's effortHours is at most weeklyBudgetHours × its weeks in that month, rounded down to a whole hour. monthWeeks gives the weeks left in each month from today; in a month where the goal starts or ends, count only its days inside the goal (days / 7). Hours the user wrote win over that cap: when the text gives hours for a goal or a month, the milestones add up to them even if a month goes over its cap; never cut them to fit.
- Never change a date, a weekly budget or an effort the user wrote. Fit weeklyBudgetHours and weeklyFreeHours by spreading work over months; if it still cannot fit, return it as written: the app reports the shortfall and the user decides.
- If "keep" is given, those rows are the user's own edits: return them unchanged, with the same keys, and plan the rest around them. Use other keys for new rows.
Return JSON only: {"goals":[...],"milestones":[...],"pursuits":[...],"notes":"one sentence"}`;

const nextWeek = (today) => weekKeyOf(addDays(today, 7));

// Weeks left in this month and the next 12, counted the way the budget checks count them (T10 checkpoint, Snow).
const OPEN = { startDate: '0000-01-01', targetDate: '9999-12-31' };
const monthWeeks = (today) => Object.fromEntries(Array.from({ length: 13 }, (_, i) => addMonths(today, i).slice(0, 7))
  .map((m) => [m, Math.round(weeksIn(OPEN, { today }, m) * 100) / 100]));

const hasRows = (keep) => Boolean(keep) && ['goals', 'milestones', 'pursuits'].some((k) => keep[k]?.length);
export const buildBreakdownMessages = (text, ctx, keep = null) => [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: JSON.stringify({ today: ctx.today, weeklyFreeHours: weekFree(ctx, nextWeek(ctx.today)), horizonEnd: horizonEnd(ctx.today), monthWeeks: monthWeeks(ctx.today), roadmap: text,
    ...(hasRows(keep) ? { keep } : {}) }) },
];

// The repair may move work; the user's asks are theirs to change (T7 grade B1).
const REPAIR_RULE = "Fix them by moving work between months or pursuits. Keep every goal's startDate, targetDate and weeklyBudgetHours as they are, and do not cut total effort: those are the user's to change. If a check cannot be fixed that way, leave it: the app shows it.";
// The user-facing "Fix: … cut scope, or raise the budget" hints contradict REPAIR_RULE, so the model never sees them (T7 re-grade N-b).
const forModel = (message) => String(message).replace(/ Fix: .*$/, '');

export const buildBreakdownRepair = (text, ctx, previous, violations, keep = null) => [
  ...buildBreakdownMessages(text, ctx, keep),
  { role: 'assistant', content: typeof previous === 'string' ? previous : JSON.stringify(previous) },
  { role: 'user', content: `The plan breaks these checks:\n${violations.map((x) => `- ${forModel(x.message)}`).join('\n')}\n${REPAIR_RULE} Return the whole plan again as JSON.` },
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const clamp = (n, lo, hi, d) => (Number.isFinite(Number(n)) && n !== null && n !== '' ? Math.min(hi, Math.max(lo, Math.round(Number(n)))) : d);
const text = (x) => String(x ?? '').trim();
const keyed = (list, prefix) => (Array.isArray(list) ? list : []).filter((x) => x && typeof x === 'object').map((x, i) => ({ ...x, key: text(x.key) || `${prefix}${i + 1}` }));

const goal = (g, today) => ({ key: g.key, title: text(g.title), why: text(g.why), metric: text(g.metric),
  startDate: DATE.test(g.startDate) ? g.startDate : today, targetDate: DATE.test(g.targetDate) ? g.targetDate : today, weeklyBudgetHours: clamp(g.weeklyBudgetHours, 1, 84, 5) });
const milestone = (m) => ({ key: m.key, goalKey: text(m.goalKey), month: MONTH.test(m.month) ? m.month : '', title: text(m.title), doneWhen: text(m.doneWhen), effortHours: clamp(m.effortHours, 0, 2000, 0) });
const pursuit = (p) => {
  const minSession = clamp(p.minSession, 1, 12, 1);
  return { key: p.key, milestoneKey: text(p.milestoneKey), kind: KINDS.includes(p.kind) ? p.kind : 'other', title: text(p.title), effortHours: clamp(p.effortHours, 1, 1000, 1),
    deadline: DATE.test(p.deadline) ? p.deadline : '', minSession, maxSession: clamp(p.maxSession, minSession, 12, Math.max(2, minSession)), resources: p.resources, ...(text(p.after) ? { after: text(p.after) } : {}) };
};

// Keep only rows that link up; every dropped row is named in a warning.
const linked = (rows, why) => ({ kept: rows.filter((r) => !why(r)), warnings: rows.filter(why).map((r) => `${r.title || 'A row'}: ${why(r)}; dropped.`) });
const msWhy = (goals) => (m) => (!goals.some((g) => g.key === m.goalKey) ? 'its goal is not in the answer' : !m.month ? 'no month' : !m.title ? 'no title' : '');
const pWhy = (ms) => (p) => (!ms.some((m) => m.key === p.milestoneKey) ? 'its month is not in the answer' : !p.deadline ? 'no deadline' : !p.title ? 'no title' : '');

const links = (p, source) => {
  const { kept, dropped } = honestLinks(p.resources, source);
  return { p: { ...p, resources: kept }, warnings: dropped.map((l) => `${p.title}: ${l} is not in your text; dropped.`) };
};

export const parseBreakdown = (json, { text: source, today }) => {
  const empty = { goals: [], milestones: [], pursuits: [], weekTargets: [] };
  if (!json || !Array.isArray(json.goals)) return { tree: empty, notes: '', warnings: ['The answer is not a breakdown (goals, months and pursuits).'] };
  const goals = keyed(json.goals, 'g').map((g) => goal(g, today)).filter((g) => g.title);
  const ms = linked(keyed(json.milestones, 'm').map(milestone), msWhy(goals));
  const ps = linked(keyed(json.pursuits, 'p').map(pursuit), pWhy(ms.kept));
  const checked = ps.kept.map((p) => links(p, source));
  return { tree: { goals, milestones: ms.kept, pursuits: checked.map((c) => c.p), weekTargets: [] }, notes: text(json.notes),
    warnings: [...ms.warnings, ...ps.warnings, ...checked.flatMap((c) => c.warnings)] };
};
