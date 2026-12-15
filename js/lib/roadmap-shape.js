// Roadmap tree shape (pure, T7): {goals[], milestones[], pursuits[], weekTargets[]?} linked by keys. Malformed → reasons
// in plain words, naming the row by its title (T7 grade S2), with a path so the row turns red. Keys never reach the text.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const str = (x) => typeof x === 'string' && x.trim() !== '';
const num = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;
const err = (message, path = {}) => ({ code: 'shape', message, path });
const needs = (name, missing, path) => (missing.length ? [err(`${name} needs ${missing.join(' and ')}`, path)] : []);
const wants = (pairs) => pairs.filter(([ok]) => !ok).map(([, what]) => what);

const goalErrors = (g) => needs(`Goal “${str(g?.title) ? g.title.trim() : 'untitled'}”`, wants([
  [str(g?.title), 'a title'], [DATE.test(g?.startDate ?? '') && DATE.test(g?.targetDate ?? ''), 'a start and a target date'],
  [num(g?.weeklyBudgetHours, 1, 84), 'a weekly budget of 1-84h']]), { goal: g?.key });

const milestoneName = (m, goals) => {
  const goal = goals.find((g) => g.key === m?.goalKey);
  if (str(m?.title)) return `Milestone “${m.title.trim()}”`;
  return `The ${MONTH.test(m?.month ?? '') ? m.month : 'undated'} milestone${goal ? ` of “${goal.title}”` : ''}`;
};
const milestoneErrors = (m, goals) => needs(milestoneName(m, goals), wants([
  [goals.some((g) => g.key === m?.goalKey), 'a goal to belong to'], [MONTH.test(m?.month ?? ''), 'a month'],
  [str(m?.title), 'a title'], [num(m?.effortHours, 0, 2000), 'effort of 0-2000h']]), { goal: m?.goalKey, milestone: m?.key });

const pursuitErrors = (p, milestones) => needs(`Pursuit “${str(p?.title) ? p.title.trim() : 'untitled'}”`, wants([
  [milestones.some((m) => m.key === p?.milestoneKey), 'a month to belong to'], [str(p?.title), 'a title'],
  [num(p?.effortHours, 1, 1000), 'effort of 1-1000h'], [DATE.test(p?.deadline ?? ''), 'a deadline'],
  [num(p?.minSession, 1, 12) && num(p?.maxSession, p?.minSession, 12), 'sessions of 1-12h']]), { pursuit: p?.key });

const targetErrors = (t, pursuits) => {
  const p = pursuits.find((x) => x.key === t?.pursuitKey);
  if (!p) return [err(`A weekly target (${t?.weekKey ?? 'no week'}) belongs to no pursuit`)];
  return str(t.weekKey) && num(t.hours, 0, 84) ? [] : [err(`The ${t.weekKey ?? 'undated'} target for “${p.title}” needs 0-84h`, { pursuit: p.key })];
};

const dupes = (list) => list.filter((x, i) => list.findIndex((y) => y?.key === x?.key) !== i);

const listed = (tree) => tree && typeof tree === 'object' && ['goals', 'milestones', 'pursuits'].every((k) => Array.isArray(tree[k]))
  && (tree.weekTargets === undefined || Array.isArray(tree.weekTargets));

export const shapeErrors = (tree) => {
  if (!listed(tree)) return [err('The answer is not a roadmap (goals, months and pursuits)')];
  const objects = (list) => list.filter((x) => x && typeof x === 'object');
  const [goals, milestones, pursuits] = [objects(tree.goals), objects(tree.milestones), objects(tree.pursuits)];
  return [
    ...tree.goals.flatMap(goalErrors),
    ...tree.milestones.flatMap((m) => milestoneErrors(m, goals)),
    ...tree.pursuits.flatMap((p) => pursuitErrors(p, milestones)),
    ...(tree.weekTargets ?? []).flatMap((t) => targetErrors(t, pursuits)),
    ...dupes([...goals, ...milestones, ...pursuits]).map((x) => err(`“${x.title ?? 'A row'}” shares its id with another row: remove one`)),
  ];
};
