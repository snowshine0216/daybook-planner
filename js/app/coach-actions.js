// Coach actions (T12): send a message (LLM via the gateway) → reply + checked proposal → apply / dismiss / undo.
// Store writes only here. The proposal is checked again against the current data before it is applied.
import { buildCoachContext } from '../lib/context.js';
import { buildCoachMessages, parseCoach, COACH_VERSION, coachTurn } from '../lib/coach-prompt.js';
import { validateProposal } from '../lib/proposals.js';
import { saveChat } from './coach-store.js';
import { applyCoach, undoCoach, dismissCoach } from './coach-proposals.js';
import { newChat, addTurns, latestChat, historyOf } from '../lib/chats.js';
import { roadmapCtx } from './roadmap-actions.js';

// The open chat: the one picked, none after "New chat", else the latest.
export const currentChat = (s) => (s.coach?.chatId === 'new' ? null : s.chats.find((c) => c.id === s.coach?.chatId) ?? latestChat(s.chats));
const setCoach = ({ setState }, patch) => setState((s) => ({ coach: { ...(s.coach ?? {}), ...patch } }));
const checked = (raw, s) => {
  const v = validateProposal(raw, s, { today: s.today, nowHour: s.nowHour, displayHours: s.displayHours });
  return { summary: String(raw.summary ?? '').slice(0, 200), ops: v.ops, errors: v.errors, status: v.ok ? 'proposed' : 'invalid' };
};

// One repair round for a non-JSON answer (live: deepseek once sent an empty body), in the same trace as the first call.
const ask = async (deps, chat, text, model) => {
  const s = deps.getState();
  const context = buildCoachContext(s, roadmapCtx(s), { notesOptIn: s.notesOptIn === true });
  // A reply may quote a note. On opt-out, resume history after the last such reply.
  const start = context.notesShared ? 0 : chat.turns.findLastIndex((t) => t.notesShared) + 1;
  const messages = buildCoachMessages({ context, history: historyOf({ turns: chat.turns.slice(start) }), message: text });
  const body = { model, json: true, promptVersion: COACH_VERSION, messages };
  const { r, repaired } = await coachTurn((job, b) => deps.llm.call(job, b), body);
  return { r, notesShared: context.notesShared, parsed: r.ok ? parseCoach(r.json) : { ok: false }, repaired };
};

const send = (deps) => async (text, model) => {
  if (!text.trim()) { deps.toast('Type a message first.'); return; }
  const existing = currentChat(deps.getState());
  const before = existing ?? newChat(deps.now(), deps.makeId('chat'));
  const user = { id: deps.makeId('turn'), role: 'user', text: text.trim() };
  const asked = await saveChat(deps, before.id, (c) => addTurns(c, [user], deps.now()), existing ? null : before);
  if (!asked) return;
  deps.setState((s) => ({ coachModel: model, coach: { ...(s.coach ?? {}), status: 'running', error: null, chatId: asked.id } }));
  const { r, parsed, repaired, notesShared } = await ask(deps, before, text.trim(), model);
  if (!parsed.ok) { setCoach(deps, { status: 'error', error: r.ok ? 'The coach answered without a reply.' : r.error ?? r.status }); return; }
  const proposal = parsed.proposal ? checked(parsed.proposal, deps.getState()) : null;
  deps.llm.outcome(r.id, { validator: proposal ? { ok: proposal.status === 'proposed', errors: proposal.errors, ops: proposal.ops.length } : { proposal: false } });
  const turn = { id: deps.makeId('turn'), role: 'coach', notesShared, text: parsed.reply, model, callId: r.id, traceId: r.traceId, ms: r.ms, proposal, ...(repaired ? { repaired } : {}) };
  // The chat as it is now: the user may have applied or undone an earlier card while waiting (T12 grade D1).
  if (!await saveChat(deps, asked.id, (c) => addTurns(c, [turn], deps.now()))) {
    setCoach(deps, { status: 'error', error: 'The reply could not be saved. Try again.' });
    return;
  }
  setCoach(deps, { status: 'idle' });
};

export const createCoachActions = (deps) => ({
  send: send(deps),
  apply: applyCoach(deps),
  undo: undoCoach(deps),
  dismiss: dismissCoach(deps),
  newChat: () => setCoach(deps, { chatId: 'new', status: 'idle', error: null }),
  openChat: (id) => setCoach(deps, { chatId: id, status: 'idle', error: null }),
});
