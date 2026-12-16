// Brief actions (T14): run the briefs that are due (once per period), regenerate one, and apply / undo / dismiss the
// Sunday check-in's next-week proposal. A pending record is written before the LLM call so a reload does not run it twice.
import { dueBriefs, pendingBrief, proactiveOf, briefId, isLocked, stampOf } from '../lib/briefs.js';
import { runBrief, briefPlan } from '../lib/brief-run.js';
import { roadmapCtx } from './roadmap-actions.js';
import { applyOps, undoOps } from './proposal-apply.js';

const ALL = ['items', 'notes', 'goals', 'pursuits', 'milestones', 'weekTargets', 'availability', 'briefs', 'settings'];
const running = (s, kind) => Boolean(s.briefRunning?.[kind]);
const setRunning = (deps, kind, on) => deps.setState((s) => ({ briefRunning: { ...(s.briefRunning ?? {}), [kind]: on } }));

const revised = (deps, doc) => ({ ...doc, updatedAt: deps.now(), rev: deps.makeId('rev') });

// The pending record is a claim: it lands only if the record is still the copy this tab read, so of two tabs (or a
// tab and the CLI) one calls the model. The final write lands only if nobody changed the record since the claim.
const runOne = async (deps, kind, s) => {
  const [startedAt, ctx] = [deps.now(), roadmapCtx(s)];
  const plan = briefPlan(kind, s, ctx);
  const pending = { ...pendingBrief(kind, s.today, startedAt, s.briefModel, plan.facts), rev: deps.makeId('rev') };
  if (!(await deps.putIf('briefs', pending, stampOf(s.briefs.find((b) => b.id === pending.id))))) return;
  const record = await runBrief({ kind, data: s, ctx, plan, model: s.briefModel, now: startedAt, startedAt,
    traceId: `pl_${deps.makeId('brief')}`, call: deps.llm.call, outcome: deps.llm.outcome });
  await deps.putIf('briefs', revised(deps, record), pending.rev);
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

// Apply / Undo / Dismiss first claim the record with a conditional write against the copy this window read, so a second
// window (whose copy is older) cannot apply the same check-in twice (T14 re-grade D2). The claimed record is then the base.
const claimProposal = async (deps, id, from, patch) => {
  const b = deps.getState().briefs.find((x) => x.id === id);
  if (!from.includes(b?.proposal?.status)) return null;
  const next = revised(deps, { ...b, proposal: { ...b.proposal, ...patch } });
  return (await deps.putIf('briefs', next, stampOf(b))) ? next : null;
};
const mark = async (deps, b, patch, user) => {
  await deps.putIf('briefs', revised(deps, { ...b, proposal: { ...b.proposal, ...patch } }), stampOf(b));
  if (user && b.callId) deps.llm.outcome(b.callId, { user });
};

const apply = (deps) => async (id) => {
  const b = await claimProposal(deps, id, ['proposed'], { status: 'applying' });
  if (!b) return;
  const r = await applyOps(deps, b.proposal.ops);
  if (r.errors) { await mark(deps, b, { status: 'invalid', errors: r.errors }, { action: 'failed', errors: r.errors }); deps.toast(`Not applied: ${r.errors[0]}`); return; }
  if (!r.ok) { await mark(deps, b, { status: 'proposed' }, null); return; }
  await mark(deps, b, { status: 'applied', appliedAt: deps.now(), undo: r.undo }, { action: 'applied', ops: r.ops.length });
  deps.toast(`Added ${r.count} block${r.count === 1 ? '' : 's'} to next week.`, () => undo(deps)(id));
};

const undo = (deps) => async (id) => {
  const b = await claimProposal(deps, id, ['applied'], { status: 'undoing' });
  if (!b) return;
  await undoOps(deps, b.proposal.undo);
  await mark(deps, b, { status: 'undone', undoneAt: deps.now() }, { action: 'undone' });
  deps.toast('Undone.');
};

const dismiss = (deps) => async (id) => {
  const b = await claimProposal(deps, id, ['proposed', 'invalid'], { status: 'dismissed' });
  if (b?.callId) deps.llm.outcome(b.callId, { user: { action: 'dismissed' } });
};

// Regenerate replaces the record of the current period only: never last week's check-in still shown on Monday (D1), and
// never an applied one (its undo would be lost).
const regenerate = (deps, gen) => (kind) => {
  const s = deps.getState();
  const b = s.briefs.find((x) => x.id === briefId(kind, s.today));
  return b && !isLocked(b) ? gen(kind) : undefined;
};

export const createBriefActions = (deps) => {
  const gen = generate(deps);
  return { runDue: runDue(deps, gen), regenerate: regenerate(deps, gen), apply: apply(deps), undo: undo(deps), dismiss: dismiss(deps) };
};
