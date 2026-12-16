// Apply / Undo / Dismiss of the Sunday check-in's next-week proposal (T14). Each first claims the record with a conditional
// write against the copy this window read, so a second window cannot act on it twice (D2). Apply and Undo can be resumed
// (third grade D7/D8): the "applying" claim carries the blocks, with their ids fixed, and their undo, so a record left
// "applying" or "undoing" (a closed tab, a failed write) offers Apply / Undo again, and repeating either is harmless.
import { stampOf } from '../lib/briefs.js';
import { validateProposal, applyProposal } from '../lib/proposals.js';
import { undoOps } from './proposal-apply.js';

const revised = (deps, doc) => ({ ...doc, updatedAt: deps.now(), rev: deps.makeId('rev') });
const recordOf = (deps, id) => deps.getState().briefs.find((x) => x.id === id);
const claim = async (deps, b, patch) => {
  const next = revised(deps, { ...b, proposal: { ...b.proposal, ...patch } });
  return (await deps.putIf('briefs', next, stampOf(b))) ? next : null;
};
const report = (deps, b, user) => { if (b.callId) deps.llm.outcome(b.callId, { user }); };
// This window is applying / undoing it right now: the card shows a label, not the buttons.
const busy = async (deps, id, run) => {
  const set = (on) => deps.setState((s) => ({ briefBusy: { ...(s.briefBusy ?? {}), [id]: on } }));
  set(true);
  try { return await run(); } finally { set(false); }
};

// The blocks to write: the ones the claim already fixed (resuming), or the proposal checked against today's data.
const planOf = (deps, p) => {
  if (p.status === 'applying' && p.writes) return { writes: p.writes, undo: p.undo };
  const s = deps.getState();
  const v = validateProposal({ ops: p.ops }, s, { today: s.today, nowHour: s.nowHour });
  return v.ok ? applyProposal(v.ops, s.items, deps.now(), () => deps.makeId('item')) : { errors: v.errors };
};

const invalid = async (deps, b, errors) => {
  const done = await claim(deps, b, { status: 'invalid', errors });
  if (done) report(deps, b, { action: 'failed', errors });
  deps.toast(`Not applied: ${errors[0]}`);
};

const writeBlocks = (deps, b, undoFn) => busy(deps, b.id, async () => {
  const saved = await Promise.all(b.proposal.writes.map((w) => deps.put('items', w)));
  if (!saved.every(Boolean)) { deps.toast('Not every block was saved. Apply again, or Undo.'); return; }
  const n = b.proposal.writes.length;
  if (!(await claim(deps, b, { status: 'applied', appliedAt: deps.now() }))) { deps.toast('This check-in changed in another window.'); return; }
  report(deps, b, { action: 'applied', ops: n });
  deps.toast(`Added ${n} block${n === 1 ? '' : 's'} to next week.`, undoFn);
});

export const apply = (deps) => async (id) => {
  const b = recordOf(deps, id);
  if (!['proposed', 'applying'].includes(b?.proposal?.status) || deps.getState().briefBusy?.[id]) return;
  const plan = planOf(deps, b.proposal);
  if (plan.errors) { await invalid(deps, b, plan.errors); return; }
  const claimed = await claim(deps, b, { status: 'applying', writes: plan.writes, undo: plan.undo });
  if (claimed) await writeBlocks(deps, claimed, () => undo(deps)(id));
};

export const undo = (deps) => async (id) => {
  const b = recordOf(deps, id);
  if (!['applied', 'applying', 'undoing'].includes(b?.proposal?.status) || deps.getState().briefBusy?.[id]) return;
  const claimed = await claim(deps, b, { status: 'undoing' });
  if (!claimed) return;
  await busy(deps, id, async () => {
    const results = await undoOps(deps, claimed.proposal.undo);
    if (!results.every(Boolean)) { deps.toast('Some blocks could not be removed. Undo again.'); return; }
    if (await claim(deps, claimed, { status: 'undone', undoneAt: deps.now() })) { report(deps, b, { action: 'undone' }); deps.toast('Undone.'); }
  });
};

export const dismiss = (deps) => async (id) => {
  const b = recordOf(deps, id);
  if (!['proposed', 'invalid'].includes(b?.proposal?.status)) return;
  if (await claim(deps, b, { status: 'dismissed' })) report(deps, b, { action: 'dismissed' });
};
