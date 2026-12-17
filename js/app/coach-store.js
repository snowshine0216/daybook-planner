// Conditional chat writes preserve concurrent turns and proposal claims.
import { stampOf } from '../lib/briefs.js';
import { updateTurn } from '../lib/chats.js';

export const saveChat = async (deps, id, change, fallback) => {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const current = deps.getState().chats.find((c) => c.id === id);
    const base = current ?? (attempt === 0 ? fallback : null);
    if (!base) return null;
    const next = change(base);
    if (!next) return null;
    const saved = { ...next, updatedAt: deps.now(), rev: deps.makeId('rev') };
    if (await deps.putIf('chats', saved, stampOf(current))) return saved;
  }
  deps.toast('The chat could not be saved. Try again.');
  return null;
};

export const proposalOf = (deps, id, turnId) => deps.getState().chats.find((c) => c.id === id)?.turns.find((t) => t.id === turnId)?.proposal;

export const changeProposal = (deps, id, turnId, allowed, patch) => saveChat(deps, id, (chat) => {
  const p = chat?.turns.find((t) => t.id === turnId)?.proposal;
  if (!p || !allowed(p)) return null;
  return updateTurn(chat, turnId, (t) => ({ ...t, proposal: { ...p, ...patch } }), deps.now());
});

export const reportCoach = (deps, chatId, turnId, user) => {
  const turn = deps.getState().chats.find((c) => c.id === chatId)?.turns.find((t) => t.id === turnId);
  if (turn?.callId) deps.llm.outcome(turn.callId, { user });
};
