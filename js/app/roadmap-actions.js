// Roadmap actions (T7): breakdown (roadmap-run.js) → editable tree (edits pin rows, undo) → accept writes every document,
// all or nothing, then the 7-day arrange takes over. Rows can be added (goal, month, pursuit) or removed; milestones are ticked.
import { recompute, editRow, addMilestone, addPursuit, addGoal, freeMonth, removeRow, setWeekTarget } from '../lib/roadmap-edit.js';
import { validateRoadmap } from '../lib/roadmap.js';
import { committedOf } from '../lib/roadmap-load.js';
import { treeToDocs } from '../lib/roadmap-accept.js';
import { availabilityOf, freeOverrides, capOf } from '../lib/free-time.js';
import { DEFAULT_TEMPLATE } from '../lib/plan-flow.js';
import { runBreakdown, keepOf } from './roadmap-run.js';

// Free time, daily cap and what accepted goals already hold, as the scheduler sees them (T7 grade S4, N12).
export const roadmapCtx = (s) => {
  const free = availabilityOf(s.availability, DEFAULT_TEMPLATE);
  return { today: s.today, nowHour: s.nowHour, availability: { byDay: free.byDay }, overrides: freeOverrides(free),
    dailyCapHours: s.planCap ?? capOf(s.availability) ?? 3, committed: committedOf(s) };
};

const breakdown = (deps) => async (text, model) => {
  if (!text.trim()) { deps.toast('Paste a roadmap first.'); return; }
  const s = deps.getState();
  const prev = s.roadmap?.status === 'ready' ? s.roadmap : null;
  if (prev) report(deps, prev, 'regenerated', { pins: Object.values(keepOf(prev)).flat().filter((r) => r.pinned).length });
  const run = { text, model, ctx: roadmapCtx(s), prev: prev?.tree ?? null, keep: keepOf(prev), traceId: `pl_${deps.makeId('roadmap')}` };
  deps.setState({ roadmap: { status: 'running', text, model }, roadmapModel: model });
  const out = await runBreakdown(deps, run);
  if (out.error) { deps.setState({ roadmap: { status: 'error', text, model, error: out.error } }); return; }
  deps.setState({ roadmap: { status: 'ready', text, model, ctx: run.ctx, traceId: run.traceId, ...out, kept: Boolean(prev), history: [], edits: 0, readyAt: deps.now() } });
};

const report = (deps, r, action, extra) => {
  const call = r.calls?.filter((c) => c.id).at(-1);
  if (call) deps.llm.outcome(call.id, { user: { action, ...extra } });
  deps.llm.span({ traceId: r.traceId, parentId: call?.id ?? null, name: `roadmap.${action}`, kind: 'user', totalMs: Date.parse(deps.now()) - Date.parse(r.readyAt), result: { action, ...extra } });
};

// Every edit re-plans week targets and re-runs the checks; the previous tree goes on the undo stack.
const edit = (deps, fn) => {
  const r = deps.getState().roadmap;
  if (r?.status !== 'ready') return;
  const tree = recompute(fn(r.tree), r.ctx);
  deps.setState({ roadmap: { ...r, tree, violations: validateRoadmap(tree, r.ctx), edits: r.edits + 1, history: [...r.history, r.tree] } });
};

const undo = (deps) => () => {
  const r = deps.getState().roadmap;
  if (r?.status !== 'ready' || !r.history.length) return;
  const tree = r.history.at(-1);
  deps.setState({ roadmap: { ...r, tree, violations: validateRoadmap(tree, r.ctx), history: r.history.slice(0, -1) } });
};

const ORDER = ['roadmaps', 'goals', 'milestones', 'pursuits', 'weekTargets'];
const docsOf = (d) => [['roadmaps', d.roadmap], ...ORDER.slice(1).flatMap((c) => d[c].map((x) => [c, x]))];

const accept = (deps) => async () => {
  const r = deps.getState().roadmap;
  if (r?.status !== 'ready' || !r.tree.goals.length) return;
  if (r.violations.some((x) => x.code === 'shape')) { deps.toast('Complete the red rows first: an incomplete plan cannot be saved.'); return; }
  deps.setState({ roadmap: { ...r, status: 'accepting' } });
  const docs = docsOf(treeToDocs(r.tree, { now: deps.now(), makeId: deps.makeId, text: r.text, model: r.model, traceId: r.traceId }));
  const written = await Promise.all(docs.map(([c, d]) => deps.put(c, d)));
  const removeAll = () => docs.forEach(([c, d]) => deps.remove(c, d.id));
  if (!written.every(Boolean)) { removeAll(); deps.setState({ roadmap: r }); return; } // all or nothing; the tree stays
  report(deps, r, 'accepted', { goals: r.tree.goals.length, edits: r.edits, problems: r.violations.length });
  const undoAccept = () => { removeAll(); report(deps, { ...r, readyAt: deps.now() }, 'undone', { after: 'accepted' }); };
  deps.setState({ roadmap: null });
  deps.toast(`Saved ${r.tree.goals.length} goal${r.tree.goals.length === 1 ? '' : 's'} with their months, pursuits and weekly targets.`, undoAccept);
  deps.afterAccept?.();
};

// The doneWhen box on a goal card (SPEC §6 Tracking, grade S7): a milestone is done when the user says so.
const tickMilestone = (deps) => async (id, done) => {
  const m = deps.getState().milestones?.find((x) => x.id === id);
  if (m) await deps.put('milestones', { ...m, status: done ? 'done' : 'open', updatedAt: deps.now() });
};

export const createRoadmapActions = (deps) => ({
  breakdown: breakdown(deps),
  edit: (kind, key, field, value) => edit(deps, (t) => editRow(t, kind, key, { [field]: value })),
  setTarget: (pursuitKey, weekKey, hours) => edit(deps, (t) => setWeekTarget(t, pursuitKey, weekKey, hours)),
  addMilestone: (goalKey) => edit(deps, (t) => addMilestone(t, goalKey, freeMonth(t, goalKey, deps.getState().today))),
  addPursuit: (milestoneKey) => edit(deps, (t) => addPursuit(t, milestoneKey, deps.getState().today)),
  addGoal: () => edit(deps, (t) => addGoal(t, deps.getState().today)),
  tickMilestone: tickMilestone(deps),
  remove: (kind, key) => edit(deps, (t) => removeRow(t, kind, key)),
  undo: undo(deps),
  accept: accept(deps),
  discard: () => { const r = deps.getState().roadmap; if (r?.status === 'ready') report(deps, r, 'discarded', {}); deps.setState({ roadmap: null }); },
});
