// Roadmap actions (T7): pasted roadmap → breakdown (LLM via the gateway) → validateRoadmap → one repair round →
// editable tree (edits pin rows, undo) → accept writes every document, all or nothing, then the 7-day arrange takes over.
import { buildBreakdownMessages, buildBreakdownRepair, parseBreakdown, BREAKDOWN_VERSION } from '../lib/roadmap-prompt.js';
import { validateRoadmap } from '../lib/roadmap.js';
import { recompute, mergePins, editRow, addMilestone, removeRow, setWeekTarget } from '../lib/roadmap-edit.js';
import { treeToDocs } from '../lib/roadmap-accept.js';
import { availabilityOf, freeOverrides } from '../lib/free-time.js';
import { DEFAULT_TEMPLATE } from '../lib/plan-flow.js';
import { addMonths } from '../lib/dates.js';

const codes = (vs) => vs.map((x) => x.code);
const answered = (r) => Boolean(r.ok) || r.status === 'json_invalid';

// Free time and cap as the scheduler sees them, so month and week capacity match what Plan can place.
export const roadmapCtx = (s) => {
  const free = availabilityOf(s.availability, DEFAULT_TEMPLATE);
  return { today: s.today, availability: { byDay: free.byDay }, overrides: freeOverrides(free), dailyCapHours: s.planCap ?? 3 };
};

const judge = (deps, r, text, ctx, prev, t0) => {
  const { tree, warnings } = parseBreakdown(r.ok ? r.json : null, { text, today: ctx.today });
  const full = recompute(prev ? mergePins(tree, prev) : tree, ctx);
  const violations = validateRoadmap(full, ctx);
  const ok = tree.goals.length > 0 && violations.length === 0;
  deps.llm.span({ traceId: r.traceId, parentId: r.id ?? null, name: 'roadmap.validate', kind: 'det', totalMs: deps.clock() - t0, result: { violations: violations.length, codes: codes(violations) } });
  if (r.id) deps.llm.outcome(r.id, { validator: { ok, codes: tree.goals.length ? codes(violations) : ['shape'] } });
  return { tree: full, warnings, violations, ok, empty: !tree.goals.length };
};

const ask = (deps, job, model, messages, traceId, parentId = null) =>
  deps.llm.call(job, { model, messages, json: true, traceId, parentId, promptVersion: BREAKDOWN_VERSION });

// As proposed; fixed by the repair round; or repaired but problems left (shown to the user, never called "fixed").
const sourceOf = (j1, r2, j2) => (j1.ok ? 'llm' : j2?.ok ? 'repaired' : r2 ? 'repair_failed' : 'llm');

const breakdown = (deps) => async (text, model) => {
  if (!text.trim()) { deps.toast('Paste a roadmap first.'); return; }
  const s = deps.getState();
  const prev = s.roadmap?.status === 'ready' ? s.roadmap : null;
  if (prev) report(deps, prev, 'regenerated', {});
  const ctx = roadmapCtx(s);
  const traceId = `pl_${deps.makeId('roadmap')}`;
  deps.setState({ roadmap: { status: 'running', text, model }, roadmapModel: model });
  const r1 = { ...(await ask(deps, 'roadmap.breakdown', model, buildBreakdownMessages(text, ctx), traceId)), traceId };
  if (!answered(r1)) { deps.setState({ roadmap: { status: 'error', text, model, error: r1.status } }); return; }
  const j1 = judge(deps, r1, text, ctx, prev?.tree, deps.clock());
  const r2 = j1.ok ? null : { ...(await ask(deps, 'roadmap.repair', model, buildBreakdownRepair(text, ctx, r1.ok ? r1.json : r1.text, j1.empty ? [{ message: 'not a breakdown' }] : j1.violations), traceId, r1.id)), traceId };
  const j2 = r2 && answered(r2) ? judge(deps, r2, text, ctx, prev?.tree, deps.clock()) : null;
  const best = j2 && !j2.empty && (j1.empty || j2.violations.length <= j1.violations.length) ? j2 : j1;
  const calls = [r1, r2].filter(Boolean).map((r) => ({ id: r.id ?? null, ok: Boolean(r.ok), status: r.status, ms: r.ms ?? null }));
  deps.setState({ roadmap: { status: 'ready', text, model, ctx, traceId, calls, source: sourceOf(j1, r2, best === j2 ? j2 : null), tree: best.tree, warnings: best.warnings,
    violations: best.violations, history: [], edited: false, readyAt: deps.now() } });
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
  deps.setState({ roadmap: { ...r, tree, violations: validateRoadmap(tree, r.ctx), edited: true, history: [...r.history, r.tree] } });
};

const undo = (deps) => () => {
  const r = deps.getState().roadmap;
  if (r?.status !== 'ready' || !r.history.length) return;
  const tree = r.history.at(-1);
  deps.setState({ roadmap: { ...r, tree, violations: validateRoadmap(tree, r.ctx), history: r.history.slice(0, -1) } });
};

const nextMonth = (tree, goalKey, today) => {
  const last = tree.milestones.filter((m) => m.goalKey === goalKey).map((m) => m.month).sort().at(-1);
  return last ? addMonths(`${last}-01`, 1).slice(0, 7) : today.slice(0, 7);
};

const ORDER = ['roadmaps', 'goals', 'milestones', 'pursuits', 'weekTargets'];
const docsOf = (d) => [['roadmaps', d.roadmap], ...ORDER.slice(1).flatMap((c) => d[c].map((x) => [c, x]))];

const accept = (deps) => async () => {
  const r = deps.getState().roadmap;
  if (r?.status !== 'ready' || !r.tree.goals.length) return;
  deps.setState({ roadmap: { ...r, status: 'accepting' } });
  const docs = docsOf(treeToDocs(r.tree, { now: deps.now(), makeId: deps.makeId, text: r.text, model: r.model, traceId: r.traceId }));
  const written = await Promise.all(docs.map(([c, d]) => deps.put(c, d)));
  const removeAll = () => docs.forEach(([c, d]) => deps.remove(c, d.id));
  if (!written.every(Boolean)) { removeAll(); deps.setState({ roadmap: r }); return; } // all or nothing; the tree stays
  report(deps, r, 'accepted', { goals: r.tree.goals.length, edited: r.edited, problems: r.violations.length });
  deps.setState({ roadmap: null });
  deps.toast(`Saved ${r.tree.goals.length} goal${r.tree.goals.length === 1 ? '' : 's'} with their months, pursuits and weekly targets.`, removeAll);
  deps.afterAccept?.();
};

export const createRoadmapActions = (deps) => ({
  breakdown: breakdown(deps),
  edit: (kind, key, field, value) => edit(deps, (t) => editRow(t, kind, key, { [field]: value })),
  setTarget: (pursuitKey, weekKey, hours) => edit(deps, (t) => setWeekTarget(t, pursuitKey, weekKey, hours)),
  addMilestone: (goalKey) => edit(deps, (t) => addMilestone(t, goalKey, nextMonth(t, goalKey, deps.getState().today))),
  remove: (kind, key) => edit(deps, (t) => removeRow(t, kind, key)),
  undo: undo(deps),
  accept: accept(deps),
  discard: () => { const r = deps.getState().roadmap; if (r?.status === 'ready') report(deps, r, 'discarded', {}); deps.setState({ roadmap: null }); },
});
