// Accepted breakdown → stored documents (pure, T7). Keys become ids; every link (goal, milestone, prerequisite, target) is by id.
import { newPursuit } from './pursuits.js';
import { milestoneEffort } from './roadmap-load.js';

const idMap = (rows, prefix, makeId) => Object.fromEntries(rows.map((r) => [r.key, makeId(prefix)]));

export const treeToDocs = (tree, { now, makeId, text, model = null, traceId = null }) => {
  const roadmap = { id: makeId('roadmap'), text, model, traceId, createdAt: now, updatedAt: now };
  const [g, m, p] = [idMap(tree.goals, 'goal', makeId), idMap(tree.milestones, 'ms', makeId), idMap(tree.pursuits, 'pur', makeId)];
  const goals = tree.goals.map((x) => ({ id: g[x.key], kind: 'outcome', title: x.title, why: x.why ?? '', metric: x.metric ?? '', startDate: x.startDate,
    targetDate: x.targetDate, weeklyBudgetHours: x.weeklyBudgetHours, roadmapId: roadmap.id, pinned: Boolean(x.pinned), done: false, createdAt: now, updatedAt: now }));
  const goalOfMs = Object.fromEntries(tree.milestones.map((x) => [x.key, g[x.goalKey]]));
  const milestones = tree.milestones.map((x) => ({ id: m[x.key], goalId: g[x.goalKey], month: x.month, title: x.title, doneWhen: x.doneWhen ?? '',
    effortHours: milestoneEffort(tree, x), status: 'open', pinned: Boolean(x.pinned), createdAt: now, updatedAt: now }));
  const pursuits = tree.pursuits.map((x) => ({ ...newPursuit({ ...x, prerequisites: x.after && p[x.after] ? [p[x.after]] : [], goalId: goalOfMs[x.milestoneKey], milestoneId: m[x.milestoneKey] }, now, p[x.key]),
    pinned: Boolean(x.pinned) }));
  const weekTargets = (tree.weekTargets ?? []).filter((t) => p[t.pursuitKey]).map((t) => ({ id: makeId('wt'), weekKey: t.weekKey, pursuitId: p[t.pursuitKey], hours: t.hours,
    pinned: Boolean(t.pinned), createdAt: now, updatedAt: now }));
  return { roadmap, goals, milestones, pursuits, weekTargets };
};
