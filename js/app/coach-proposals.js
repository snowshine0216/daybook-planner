// Durable proposal recovery fixes ids and undo before any task write.
import { validateProposal, applyProposal } from '../lib/proposals.js';
import { undoOps } from './proposal-apply.js';
import { proposalOf, changeProposal, reportCoach } from './coach-store.js';

const locked = async (deps, chatId, turnId, run) => {
  try {
    const ok = await deps.withProposalLock(`${chatId}:${turnId}`, run);
    if (!ok) deps.toast('This proposal is changing in another window. Try again when it finishes.');
  } catch { deps.toast('Could not change this proposal. Use a supported browser and try again.'); }
};

const busy = async (deps, id, run) => {
  if (deps.getState().coach?.busy?.[id]) return;
  const set = (on) => deps.setState((s) => ({ coach: { ...s.coach, busy: { ...s.coach?.busy, [id]: on } } }));
  set(true);
  try { await run(); } finally { set(false); }
};

const claim = async (deps, chatId, turnId, allowed, patch) => {
  const token = deps.makeId('claim');
  const chat = await changeProposal(deps, chatId, turnId, allowed, { ...patch, token });
  return chat ? token : null;
};
const finish = (deps, chatId, turnId, token, patch) => changeProposal(deps, chatId, turnId, (p) => p.token === token, patch);
const checked = (deps, ops) => {
  const s = deps.getState();
  return validateProposal({ ops }, s, { today: s.today, nowHour: s.nowHour, displayHours: s.displayHours });
};

// Saved tasks may have been edited since an interruption. Resume only missing additions or unchanged originals.
const resumePlan = (deps, p) => {
  const items = deps.getState().items;
  const pending = p.writes.map((w, i) => {
    const current = items.find((it) => it.id === w.id);
    return !current || (p.undo[i].put && JSON.stringify(current) === JSON.stringify(p.undo[i].put));
  });
  const ops = p.ops.filter((_, i) => pending[i]);
  const v = ops.length ? checked(deps, ops) : { ok: true };
  return v.ok ? { writes: p.writes, undo: p.undo, pending } : { errors: v.errors };
};

const planOf = (deps, p) => {
  if (p.status === 'applying') return resumePlan(deps, p);
  const v = checked(deps, p.ops);
  if (!v.ok) return { errors: v.errors };
  return applyProposal(v.ops, deps.getState().items, deps.now(), () => deps.makeId('item'));
};

const rollback = async (deps, chatId, turnId, token, plan, saved) => {
  const results = await undoOps(deps, plan.undo.filter((_, i) => saved[i]));
  if (!results.every(Boolean)) { deps.toast('Some changes could not be restored. Undo again.'); return; }
  await finish(deps, chatId, turnId, token, { status: 'proposed', writes: null, undo: null });
  deps.toast('Not applied: a change could not be saved, so the others were taken back.');
};

const write = async (deps, chatId, turnId, token, plan, resumed) => {
  const pending = plan.writes.filter((_, i) => !resumed || plan.pending[i]);
  const saved = await Promise.all(pending.map((w) => deps.put('items', w)));
  if (!saved.every(Boolean)) {
    if (resumed) { deps.toast('Apply was interrupted. Apply again, or Undo.'); return; }
    await rollback(deps, chatId, turnId, token, plan, saved);
    return;
  }
  if (!await finish(deps, chatId, turnId, token, { status: 'applied', appliedAt: deps.now() })) return;
  reportCoach(deps, chatId, turnId, { action: 'applied', ops: plan.writes.length });
  deps.toast(`Applied ${plan.writes.length} change${plan.writes.length === 1 ? '' : 's'}.`, () => undoCoach(deps)(chatId, turnId));
};

const invalid = async (deps, chatId, turnId, p, errors) => {
  const saved = await changeProposal(deps, chatId, turnId, (x) => x === p, { status: 'invalid', errors });
  if (saved) reportCoach(deps, chatId, turnId, { action: 'failed', errors });
};

const runApply = async (deps, chatId, turnId) => {
  const p = proposalOf(deps, chatId, turnId);
  if (!['proposed', 'applying'].includes(p?.status)) return;
  const plan = planOf(deps, p);
  if (plan.errors) {
    if (p.status === 'proposed') await invalid(deps, chatId, turnId, p, plan.errors);
    deps.toast(`Not applied: ${plan.errors[0]}`);
    return;
  }
  const token = await claim(deps, chatId, turnId, (x) => x === p, { status: 'applying', ...plan });
  if (token) await write(deps, chatId, turnId, token, plan, p.status === 'applying');
};

export const applyCoach = (deps) => (chatId, turnId) => busy(deps, turnId, () => locked(deps, chatId, turnId, () => runApply(deps, chatId, turnId)));

export const undoCoach = (deps) => (chatId, turnId) => busy(deps, turnId, () => locked(deps, chatId, turnId, async () => {
  const p = proposalOf(deps, chatId, turnId);
  if (!['applied', 'applying', 'undoing'].includes(p?.status)) return;
  const token = await claim(deps, chatId, turnId, (x) => x === p, { status: 'undoing' });
  if (!token) return;
  const results = await undoOps(deps, p.undo);
  if (!results.every(Boolean)) { deps.toast('Some changes could not be restored. Undo again.'); return; }
  if (await finish(deps, chatId, turnId, token, { status: 'undone', undoneAt: deps.now() })) {
    reportCoach(deps, chatId, turnId, { action: 'undone' });
    deps.toast('Undone.');
  }
}));

export const dismissCoach = (deps) => async (chatId, turnId) => {
  const saved = await changeProposal(deps, chatId, turnId, (p) => ['proposed', 'invalid'].includes(p.status), { status: 'dismissed' });
  if (saved) reportCoach(deps, chatId, turnId, { action: 'dismissed' });
};
