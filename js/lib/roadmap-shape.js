// Roadmap tree shape (pure, T7): {goals[], milestones[], pursuits[], weekTargets[]?} linked by keys. Malformed → reasons.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const str = (x) => typeof x === 'string' && x.trim() !== '';
const num = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;
const err = (message) => ({ code: 'shape', message, path: {} });

const dupes = (list) => list.map((x) => x?.key).filter((k, i, all) => all.indexOf(k) !== i);

const goalErrors = (g) => (str(g?.key) && str(g.title) && DATE.test(g.startDate ?? '') && DATE.test(g.targetDate ?? '') && num(g.weeklyBudgetHours, 1, 84)
  ? [] : [err(`goal ${g?.key ?? '?'} needs key, title, startDate, targetDate and a weekly budget of 1-84h`)]);
const milestoneErrors = (m, goals) => (str(m?.key) && goals.has(m.goalKey) && MONTH.test(m.month ?? '') && str(m.title) && num(m.effortHours, 0, 2000)
  ? [] : [err(`milestone ${m?.key ?? '?'} needs key, a known goalKey, month YYYY-MM, title and effort hours`)]);
const pursuitErrors = (p, milestones) => (str(p?.key) && milestones.has(p.milestoneKey) && str(p.title) && num(p.effortHours, 1, 1000) && DATE.test(p.deadline ?? '')
  && num(p.minSession, 1, 12) && num(p.maxSession, p.minSession, 12)
  ? [] : [err(`pursuit ${p?.key ?? '?'} needs key, a known milestoneKey, title, effort 1-1000h, deadline and sessions 1-12h`)]);
const targetErrors = (t, pursuits) => (str(t?.weekKey) && pursuits.has(t.pursuitKey) && num(t.hours, 0, 84) ? [] : [err('a week target needs weekKey, a known pursuitKey and hours')]);

const listed = (tree) => tree && typeof tree === 'object' && ['goals', 'milestones', 'pursuits'].every((k) => Array.isArray(tree[k]))
  && (tree.weekTargets === undefined || Array.isArray(tree.weekTargets));

export const shapeErrors = (tree) => {
  if (!listed(tree)) return [err('a roadmap is {goals: [], milestones: [], pursuits: [], weekTargets: []}')];
  const keys = (list) => new Set(list.map((x) => x?.key));
  return [
    ...tree.goals.flatMap(goalErrors),
    ...tree.milestones.flatMap((m) => milestoneErrors(m, keys(tree.goals))),
    ...tree.pursuits.flatMap((p) => pursuitErrors(p, keys(tree.milestones))),
    ...(tree.weekTargets ?? []).flatMap((t) => targetErrors(t, keys(tree.pursuits))),
    ...dupes([...tree.goals, ...tree.milestones, ...tree.pursuits]).map((k) => err(`key ${k} is used twice`)),
  ];
};
