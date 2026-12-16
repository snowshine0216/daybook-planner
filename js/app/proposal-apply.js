// Apply / undo a proposal's ops (I/O, shared by the coach and the Sunday check-in). The ops are checked again against the
// data as it is now; a half-saved apply is taken back, so a proposal is applied whole or not at all (T12 grade N2).
import { validateProposal, applyProposal, undoSteps } from '../lib/proposals.js';

export const undoOps = async (deps, undo) => {
  const { puts, removes } = undoSteps(undo ?? []);
  return Promise.all([...puts.map((d) => deps.put('items', d)), ...removes.map((id) => deps.remove('items', id))]);
};

// → { ok: true, ops, undo, count } · { ok: false, errors } (no longer valid) · { ok: false, rolledBack: true } (a write failed).
export const applyOps = async (deps, ops) => {
  const s = deps.getState();
  const v = validateProposal({ ops }, s, { today: s.today, nowHour: s.nowHour });
  if (!v.ok) return { ok: false, errors: v.errors };
  const { writes, undo } = applyProposal(v.ops, s.items, deps.now(), () => deps.makeId('item'));
  const saved = await Promise.all(writes.map((w) => deps.put('items', w)));
  if (saved.every(Boolean)) return { ok: true, ops: v.ops, undo, count: writes.length };
  await undoOps(deps, undo.filter((_, i) => saved[i]));
  deps.toast('Not applied: a change could not be saved, so the others were taken back.');
  return { ok: false, rolledBack: true };
};
