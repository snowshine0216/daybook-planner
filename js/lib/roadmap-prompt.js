// Breakdown job (pure, T7): pasted roadmap → {goals, milestones, pursuits}. The model proposes; validateRoadmap decides.
// Week targets are not asked for: code spreads the effort (roadmap-weeks.js), so the model has less to get wrong.
import { KINDS } from './pursuits.js';
import { honestLinks } from './intake-links.js';
import { horizonEnd, weekCapacity, weekKeyOf } from './roadmap-weeks.js';
import { addDays } from './dates.js';

export const BREAKDOWN_VERSION = 'breakdown@1';

const SYSTEM = `You turn a pasted roadmap (one or more goals, Markdown or text, English or Chinese) into a plan.
Levels: goal → monthly milestones → pursuits (concrete things to do: books, courses, videos, skills, projects, practice).
Rules:
- One goal per goal in the text. Never invent goals. Every roadmap line maps to at least one milestone or pursuit.
- Goal: key, title, why, metric, startDate, targetDate (YYYY-MM-DD), weeklyBudgetHours (from the text, else a modest guess).
- Milestone: key, goalKey, month (YYYY-MM), title, doneWhen (how you know it is done), effortHours. One per month per goal at most, inside the goal's dates.
- Create pursuits only for milestones in the current and next month (up to horizonEnd). Later months keep only the milestone and its effortHours.
- Pursuit: key, milestoneKey, kind (${KINDS.join('/')}), title, effortHours, deadline (inside its milestone month), minSession, maxSession (hours, 1-12), resources (links), after (key of a pursuit that must finish first, optional).
- Copy links exactly as written in the text, character for character. Never invent links.
- Fit weeklyBudgetHours and weeklyFreeHours. If the roadmap cannot fit, still return the milestones: the app reports the shortfall.
Return JSON only: {"goals":[...],"milestones":[...],"pursuits":[...],"notes":"one sentence"}`;

const nextWeek = (today) => weekKeyOf(addDays(today, 7));

export const buildBreakdownMessages = (text, ctx) => [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: JSON.stringify({ today: ctx.today, weeklyFreeHours: weekCapacity(ctx, nextWeek(ctx.today)), horizonEnd: horizonEnd(ctx.today), roadmap: text }) },
];

export const buildBreakdownRepair = (text, ctx, previous, violations) => [
  ...buildBreakdownMessages(text, ctx),
  { role: 'assistant', content: typeof previous === 'string' ? previous : JSON.stringify(previous) },
  { role: 'user', content: `The plan breaks these checks. Fix every one and return the whole plan again as JSON:\n${violations.map((x) => `- ${x.message}`).join('\n')}` },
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
const linked = (rows, ok, why) => ({ kept: rows.filter(ok), warnings: rows.filter((r) => !ok(r)).map((r) => `${r.title || r.key}: ${why}; dropped.`) });

const links = (p, source) => {
  const { kept, dropped } = honestLinks(p.resources, source);
  return { p: { ...p, resources: kept }, warnings: dropped.map((l) => `${p.title}: ${l} is not in your text; dropped.`) };
};

export const parseBreakdown = (json, { text: source, today }) => {
  const empty = { goals: [], milestones: [], pursuits: [], weekTargets: [] };
  if (!json || !Array.isArray(json.goals)) return { tree: empty, warnings: ['The answer is not a breakdown ({goals, milestones, pursuits}).'] };
  const goals = keyed(json.goals, 'g').map((g) => goal(g, today)).filter((g) => g.title);
  const ms = linked(keyed(json.milestones, 'm').map(milestone), (m) => goals.some((g) => g.key === m.goalKey) && m.month && m.title, 'no goal or month');
  const ps = linked(keyed(json.pursuits, 'p').map(pursuit), (p) => ms.kept.some((m) => m.key === p.milestoneKey) && p.title && p.deadline, 'no milestone or deadline');
  const checked = ps.kept.map((p) => links(p, source));
  return { tree: { goals, milestones: ms.kept, pursuits: checked.map((c) => c.p), weekTargets: [] },
    warnings: [...ms.warnings, ...ps.warnings, ...checked.flatMap((c) => c.warnings)] };
};
