// Breakdown run (T7): pasted roadmap → `roadmap.breakdown` (LLM via the gateway) → validateRoadmap → at most one repair round
// for what the model may fix → tree. The guard (grade B1): a goal over its own budget never goes to the model, and a repair
// that changed a date, a budget or cut effort is not used: the first answer stays, the change is named.
import { buildBreakdownMessages, buildBreakdownRepair, parseBreakdown, BREAKDOWN_VERSION, REPAIR_VERSION } from '../lib/roadmap-prompt.js';
import { validateRoadmap } from '../lib/roadmap.js';
import { recompute } from '../lib/roadmap-edit.js';
import { mergePins, keptRows } from '../lib/roadmap-pins.js';
import { repairList, changedAsks } from '../lib/roadmap-guard.js';

const codes = (vs) => vs.map((x) => x.code);
const answered = (r) => Boolean(r.ok) || r.status === 'json_invalid';
const span = (deps, r, name, t0, result) => deps.llm.span({ traceId: r.traceId, parentId: r.id ?? null, name, kind: 'det', totalMs: deps.clock() - t0, result });

const judge = (deps, r, run, t0) => {
  const { tree, warnings, notes } = parseBreakdown(r.ok ? r.json : null, { text: run.text, today: run.ctx.today });
  const full = recompute(run.prev ? mergePins(tree, run.prev) : tree, run.ctx);
  const violations = validateRoadmap(full, run.ctx);
  const ok = tree.goals.length > 0 && violations.length === 0;
  span(deps, r, 'roadmap.validate', t0, { violations: violations.length, codes: codes(violations) });
  if (r.id) deps.llm.outcome(r.id, { validator: { ok, codes: tree.goals.length ? codes(violations) : ['shape'] } });
  return { tree: full, warnings, notes, violations, ok, empty: !tree.goals.length };
};

const ask = (deps, run, job, messages, parentId = null) => deps.llm.call(job, { model: run.model, messages, json: true, traceId: run.traceId, parentId,
  promptVersion: job === 'roadmap.repair' ? REPAIR_VERSION : BREAKDOWN_VERSION }).then((r) => ({ ...r, traceId: run.traceId }));

const repair = async (deps, run, r1, j1, fix) => {
  const t0 = deps.clock();
  const messages = buildBreakdownRepair(run.text, run.ctx, r1.ok ? r1.json : r1.text, fix, run.keep);
  span(deps, r1, 'roadmap.repair', t0, { codes: codes(fix) });
  const r2 = await ask(deps, run, 'roadmap.repair', messages, r1.id ?? null);
  if (r1.id && r2.id) deps.llm.outcome(r1.id, { repairedBy: r2.id });
  return { r2, j2: answered(r2) ? judge(deps, r2, run, deps.clock()) : null };
};

// Which answer the user sees, and how it is labelled.
const pick = (deps, j1, r2, j2) => {
  if (!r2) return { best: j1, source: 'llm', changes: [] };
  if (!j2 || j2.empty) return { best: j1, source: 'repair_failed', changes: [] };
  const changes = j1.empty ? [] : changedAsks(j1.tree, j2.tree);
  if (changes.length) {
    span(deps, r2, 'roadmap.guard', deps.clock(), { rejected: true, changes });
    return { best: j1, source: 'repair_rejected', changes };
  }
  const better = j1.empty || j2.violations.length <= j1.violations.length;
  return { best: better ? j2 : j1, source: better && j2.ok ? 'repaired' : 'repair_failed', changes: [] };
};

export const runBreakdown = async (deps, run) => {
  const r1 = await ask(deps, run, 'roadmap.breakdown', buildBreakdownMessages(run.text, run.ctx, run.keep));
  if (!answered(r1)) return { error: r1.status };
  const j1 = judge(deps, r1, run, deps.clock());
  const fix = j1.empty ? [{ message: 'The answer is not a breakdown: return {goals, milestones, pursuits}.' }] : repairList(j1.violations);
  const { r2, j2 } = j1.ok || !fix.length ? {} : await repair(deps, run, r1, j1, fix);
  const { best, source, changes } = pick(deps, j1, r2, j2);
  const calls = [r1, r2].filter(Boolean).map((r) => ({ id: r.id ?? null, ok: Boolean(r.ok), status: r.status, ms: r.ms ?? null }));
  return { calls, source, changes, tree: best.tree, warnings: best.warnings, notes: best.notes, violations: best.violations };
};

export const keepOf = (prev) => (prev ? keptRows(prev.tree) : null);
