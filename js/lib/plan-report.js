// Progress report as Markdown (pure, T8): per goal its pace, burn-up numbers, milestones ✓/✗, this week and deferral reasons.
import { goalProgress, paceLabel, burnup } from './progress.js';
import { weekKeyOf } from './roadmap-weeks.js';
import { startOfWeek } from './dates.js';
import { planOf, planCtx } from './plan-io.js';

const sum = (list) => list.reduce((a, x) => a + (Number(x.hours) || 0), 0);
const doneOf = (blocks, ids) => sum(blocks.filter((b) => ids.includes(b.pursuitId) && b.status === 'done'));

const burnTable = (series) => ['| Month | Planned (cumulative) | Done (cumulative) |', '|---|---|---|', ...series.map((p) => `| ${p.month} | ${p.planned} | ${p.done ?? ''} |`)].join('\n');

const milestoneLines = (plan, g) => plan.milestones.filter((m) => m.goalId === g.id).map((m) => {
  const done = doneOf(plan.blocks, plan.pursuits.filter((p) => p.milestoneId === m.id).map((p) => p.id));
  return `- ${done >= m.effortHours && m.effortHours > 0 ? '✓' : '✗'} ${m.month} ${m.title} (${done} / ${m.effortHours}h)`;
});

const thisWeek = (plan, pursuits, today) => {
  const week = weekKeyOf(today);
  const from = startOfWeek(today);
  const rows = pursuits.map((p) => ({ p, target: sum(plan.weekTargets.filter((t) => t.pursuitId === p.id && t.weekKey === week)),
    done: sum(plan.blocks.filter((b) => b.pursuitId === p.id && b.status === 'done' && b.date >= from && b.date <= today)) })).filter((r) => r.target || r.done);
  return rows.length ? [`### This week (${week})`, ...rows.map((r) => `- ${r.p.title}: ${r.target}h target, ${r.done}h done`)] : [];
};

const deferred = (plan, pursuits) => {
  const ids = pursuits.map((p) => p.id);
  const lines = plan.blocks.filter((b) => ids.includes(b.pursuitId)).flatMap((b) => (b.defers ?? []).map((d) => `- ${b.title} (${d.from ?? b.date}): ${d.reason}`));
  return lines.length ? ['### Deferred', ...lines] : [];
};

const goalSection = (state, plan, g) => {
  const ctx = planCtx(state);
  const data = { milestones: plan.milestones, pursuits: plan.pursuits, items: plan.blocks, weekTargets: plan.weekTargets };
  const p = goalProgress(g, data, ctx);
  const mine = plan.pursuits.filter((x) => x.goalId === g.id);
  return [`## ${g.title} — ${paceLabel(p)}`, `Done ${p.done}h · expected ${p.expected}h by today · planned ${p.planned}h · target ${g.targetDate} · ${g.weeklyBudgetHours}h/week`,
    '', burnTable(burnup(g, data, ctx)), '', '### Milestones', ...milestoneLines(plan, g), ...thisWeek(plan, mine, state.today), ...deferred(plan, mine)].join('\n');
};

const loose = (plan) => {
  const list = plan.pursuits.filter((p) => !p.goalId);
  return list.length ? ['## Pursuits without a goal', ...list.map((p) => `- ${p.title}: ${doneOf(plan.blocks, [p.id])} / ${p.effortHours}h, due ${p.deadline ?? '—'}`)].join('\n') : '';
};

export const planReport = (state, now) => {
  const plan = planOf(state);
  const body = [...plan.goals.map((g) => goalSection(state, plan, g)), loose(plan)].filter(Boolean);
  return `# Plan progress — ${state.today}\n\n_Exported ${now} from Daybook._\n\n${body.length ? body.join('\n\n') : 'No goals or pursuits yet.'}\n`;
};
