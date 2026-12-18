// Plan file (pure, T8, D9): export daybook.plan/v1, diff preview, merge with id remap, replace lists.
// Plan data = outcome goals, milestones, pursuits, week targets and blocks (task items linked to a pursuit).
import { goalProgress } from './progress.js';
import { availabilityOf, freeOverrides } from './free-time.js';
import { DEFAULT_TEMPLATE } from './plan-flow.js';
import { PLAN_SCHEMA, PLAN_LISTS, parsePlanFile } from './plan-io-check.js';

export { PLAN_SCHEMA, parsePlanFile };
const STORE = { goals: 'goals', milestones: 'milestones', pursuits: 'pursuits', weekTargets: 'weekTargets', blocks: 'items' };
const PREFIX = { goals: 'goal', milestones: 'ms', pursuits: 'pur', weekTargets: 'wt', blocks: 'item' };

const stripPrivate = ({ completion: _completion, ...rest }) => rest;
export const planOf = (s) => ({ goals: (s.goals ?? []).filter((g) => g.kind === 'outcome'), milestones: s.milestones ?? [], pursuits: s.pursuits ?? [],
  weekTargets: s.weekTargets ?? [], blocks: (s.items ?? []).filter((i) => i.pursuitId).map(stripPrivate) });

export const planCtx = (s) => {
  const free = availabilityOf(s.availability ?? [], DEFAULT_TEMPLATE);
  return { today: s.today, availability: { byDay: free.byDay, ranges: free.ranges ?? [] }, overrides: freeOverrides(free), dailyCapHours: s.planCap ?? 3 };
};
const progressOf = (s, plan) => Object.fromEntries(plan.goals.map((g) => {
  const p = goalProgress(g, { milestones: plan.milestones, pursuits: plan.pursuits, items: plan.blocks, weekTargets: plan.weekTargets }, planCtx(s));
  return [g.id, { done: p.done, planned: p.planned, expected: p.expected, status: p.status }];
}));

export const exportPlan = (state, now) => {
  const plan = planOf(state);
  return { schema: PLAN_SCHEMA, exportedAt: now, app: 'daybook', ...plan, progress: progressOf(state, plan) };
};

// Same thing = same id and the same title (week targets: same pursuit and week). Same id, other thing = a clash → new id.
const sameThing = (name, a, b) => (name === 'weekTargets' ? a.pursuitId === b.pursuitId && a.weekKey === b.weekKey : a.title === b.title);
const mapped = (map, id) => Object.hasOwn(map, id) ? map[id] : id;
const relink = (map) => (d) => ({ ...d,
  ...(d.goalId ? { goalId: mapped(map, d.goalId) } : {}), ...(d.milestoneId ? { milestoneId: mapped(map, d.milestoneId) } : {}),
  ...(d.pursuitId ? { pursuitId: mapped(map, d.pursuitId) } : {}), ...(Array.isArray(d.prerequisites) ? { prerequisites: d.prerequisites.map((x) => mapped(map, x)) } : {}) });

// One pass per list in link order (a goal's new id is known before its milestones are checked).
const plan2writes = (plan, state, makeId) => PLAN_LISTS.reduce((acc, name) => {
  const here = new Map((state[STORE[name]] ?? []).map((d) => [d.id, d]));
  const rows = plan[name].map(relink(acc.map)).map((d) => {
    const old = here.get(d.id);
    if (!old) return { d, op: 'add' };
    return sameThing(name, old, d) ? { d, op: 'skip' } : { d, op: 'remap', id: makeId(PREFIX[name], d.id) };
  });
  const map = Object.fromEntries(rows.filter((r) => r.op === 'remap').map((r) => [r.d.id, r.id]));
  return { map: { ...acc.map, ...map }, rows: [...acc.rows, ...rows.map((r) => ({ ...r, name }))] };
}, { map: {}, rows: [] });

// Keep renamed ancestors and prerequisite chains only when a new write needs them.
// Resolve all ids before checking dependencies, including references between pursuits in the same list.
const written = (r) => r.op === 'add' || r.op === 'remap';
const ancestors = ['pursuits', 'milestones', 'goals'];
const dependencies = (d) => [d.goalId, d.milestoneId, d.pursuitId, ...(d.prerequisites ?? [])].filter(Boolean);
const ancestorCopy = (r) => r.op === 'remap' && ancestors.includes(r.name);

// Local queue and Set keep this traversal bounded to reachable rows and their links.
const neededCopies = (rows, candidates) => {
  const queue = rows.filter((r) => written(r) && !ancestorCopy(r));
  const seen = new Set();
  for (let i = 0; i < queue.length; i += 1) {
    for (const id of dependencies(queue[i].d)) {
      const row = candidates.get(id);
      if (!row || seen.has(row)) continue;
      seen.add(row);
      queue.push(row);
    }
  }
  return seen;
};
const keepEmptyCopies = (rows) => {
  const candidates = new Map(rows.filter(ancestorCopy).map((r) => [r.id, r]));
  const needed = neededCopies(rows, candidates);
  return rows.map((r) => (ancestorCopy(r) && !needed.has(r) ? { ...r, op: 'kept' } : r));
};
const planRows = (plan, state, makeId) => {
  const { map, rows } = plan2writes(plan, state, makeId);
  return { map, rows: keepEmptyCopies(rows.map((r) => ({ ...r, d: relink(map)(r.d) }))) };
};

export const mergePlan = (plan, state, makeId) => {
  const { rows } = planRows(plan, state, makeId);
  const writes = rows.filter(written).map((r) => [STORE[r.name], { ...r.d, id: r.op === 'remap' ? r.id : r.d.id }]);
  return { writes, remapped: rows.filter((r) => r.op === 'remap').length, skipped: rows.filter((r) => !written(r)).length };
};

const zero = () => Object.fromEntries(PLAN_LISTS.map((n) => [n, 0]));
const TITLED = [['goals', 'goal'], ['pursuits', 'pursuit']];
// Preview: what a merge would add, what is already here, and same-title things that would become a second copy.
const KIND = { goals: 'goal', milestones: 'milestone', pursuits: 'pursuit' };
const keptList = (rows, state) => rows.filter((r) => r.op === 'kept')
  .map((r) => ({ kind: KIND[r.name], title: (state[STORE[r.name]] ?? []).find((d) => d.id === r.d.id)?.title ?? '', as: r.d.title }));
export const diffImport = (plan, state) => {
  const { rows } = planRows(plan, state, (p, id) => `${p}-${id}-preview`);
  const add = rows.filter(written).reduce((a, r) => ({ ...a, [r.name]: a[r.name] + 1 }), zero());
  const conflicts = TITLED.flatMap(([name, kind]) => rows.filter((r) => r.name === name && written(r))
    .filter((r) => (state[name] ?? []).some((d) => d.title === r.d.title && d.id !== r.d.id)).map((r) => ({ kind, title: r.d.title })));
  return { add, unchanged: rows.filter((r) => r.op === 'skip').length, conflicts, kept: keptList(rows, state) };
};

const LABEL = [['goals', 'goal'], ['milestones', 'milestone'], ['pursuits', 'pursuit'], ['weekTargets', 'week target'], ['blocks', 'block']];
export const countText = (add) => LABEL.map(([k, word]) => `+${add[k]} ${word}${add[k] === 1 ? '' : 's'}`).join(', ');

// Replace (one-way door): plan collections become the file's; period goals and plain tasks stay.
export const replaceLists = (plan, state) => ({
  goals: [...(state.goals ?? []).filter((g) => g.kind !== 'outcome'), ...plan.goals],
  milestones: plan.milestones, pursuits: plan.pursuits, weekTargets: plan.weekTargets,
  items: [...(state.items ?? []).filter((i) => !i.pursuitId), ...plan.blocks],
});
