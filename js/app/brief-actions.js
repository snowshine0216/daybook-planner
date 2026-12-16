// Brief actions (T14): run the briefs that are due (once per period), regenerate one, and apply / undo / dismiss the
// Sunday check-in's next-week proposal. A pending record is written before the LLM call so a reload does not run it twice.
import { dueBriefs, pendingBrief, proactiveOf } from '../lib/briefs.js';
import { runBrief, briefPlan } from '../lib/brief-run.js';
import { roadmapCtx } from './roadmap-actions.js';
import { applyOps, undoOps } from './proposal-apply.js';

const ALL = ['items', 'notes', 'goals', 'pursuits', 'milestones', 'weekTargets', 'availability', 'briefs', 'settings'];
const running = (s, kind) => Boolean(s.briefRunning?.[kind]);
const setRunning = (deps, kind, on) => deps.setState((s) => ({ briefRunning: { ...(s.briefRunning ?? {}), [kind]: on } }));

const stamp = (doc) => (doc ? String(doc.updatedAt ?? '') : 'none');

// The pending record is a claim: it lands only if the record is still the copy this tab read, so of two tabs (or a
// tab and the CLI) one calls the model. The final write lands only if nobody changed the record since the claim.
const runOne = async (deps, kind, s) => {
  const [startedAt, ctx] = [deps.now(), roadmapCtx(s)];
  const plan = briefPlan(kind, s, ctx);
  const pending = pendingBrief(kind, s.today, startedAt, s.briefModel, plan.facts);
  if (!(await deps.putIf('briefs', pending, stamp(s.briefs.find((b) => b.id === pending.id))))) return;
  const record = await runBrief({ kind, data: s, ctx, plan, model: s.briefModel, now: startedAt, startedAt,
    traceId: `pl_${deps.makeId('brief')}`, call: deps.llm.call, outcome: deps.llm.outcome });
  await deps.putIf('briefs', { ...record, updatedAt: deps.now() }, pending.updatedAt);
};

const generate = (deps) => async (kind) => {
  const s = deps.getState();
  if (running(s, kind)) return;
  setRunning(deps, kind, true);
  try { await runOne(deps, kind, s); } finally { setRunning(deps, kind, false); }
};

const runDue = (deps, gen) => async () => {
  const s = deps.getState();
  if (!ALL.every((c) => s.loaded.includes(c))) return;
  const due = dueBriefs(s.briefs, { today: s.today, nowHour: s.nowHour, nowMs: Date.parse(deps.now()) }, proactiveOf(s.settings)).filter((k) => !running(s, k));
  for (const kind of due) await gen(kind);
};

const mark = (deps, id, patch, user) => {
  const b = deps.getState().briefs.find((x) => x.id === id);
  if (!b) return;
  deps.put('briefs', { ...b, proposal: { ...b.proposal, ...patch }, updatedAt: deps.now() });
  if (b.callId) deps.llm.outcome(b.callId, { user });
};
const proposalOf = (deps, id) => deps.getState().briefs.find((b) => b.id === id)?.proposal;

const apply = (deps) => async (id) => {
  if (proposalOf(deps, id)?.status !== 'proposed') return;
  const r = await applyOps(deps, proposalOf(deps, id).ops);
  if (r.errors) { mark(deps, id, { status: 'invalid', errors: r.errors }, { action: 'failed', errors: r.errors }); deps.toast(`Not applied: ${r.errors[0]}`); return; }
  if (!r.ok) return;
  mark(deps, id, { status: 'applied', appliedAt: deps.now(), undo: r.undo }, { action: 'applied', ops: r.ops.length });
  deps.toast(`Added ${r.count} block${r.count === 1 ? '' : 's'} to next week.`, () => undo(deps)(id));
};

const undo = (deps) => async (id) => {
  if (proposalOf(deps, id)?.status !== 'applied') return;
  await undoOps(deps, proposalOf(deps, id).undo);
  mark(deps, id, { status: 'undone', undoneAt: deps.now() }, { action: 'undone' });
  deps.toast('Undone.');
};

const dismiss = (deps) => (id) => {
  if (['proposed', 'invalid'].includes(proposalOf(deps, id)?.status)) mark(deps, id, { status: 'dismissed' }, { action: 'dismissed' });
};

export const createBriefActions = (deps) => {
  const gen = generate(deps);
  return { runDue: runDue(deps, gen), regenerate: gen, apply: apply(deps), undo: undo(deps), dismiss: dismiss(deps) };
};
