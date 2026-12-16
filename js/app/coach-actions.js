// Coach actions (T12): send a message (LLM via the gateway) → reply + checked proposal → apply / dismiss / undo.
// Store writes only here. The proposal is checked again against the current data before it is applied.
import { buildCoachContext } from '../lib/context.js';
import { buildCoachMessages, parseCoach, COACH_VERSION } from '../lib/coach-prompt.js';
import { validateProposal, applyProposal, undoSteps } from '../lib/proposals.js';
import { newChat, addTurns, updateTurn, latestChat, historyOf } from '../lib/chats.js';
import { roadmapCtx } from './roadmap-actions.js';

// The open chat: the one picked, none after "New chat", else the latest.
export const currentChat = (s) => (s.coach?.chatId === 'new' ? null : s.chats.find((c) => c.id === s.coach?.chatId) ?? latestChat(s.chats));
const setCoach = ({ setState }, patch) => setState((s) => ({ coach: { ...(s.coach ?? {}), ...patch } }));
const checked = (raw, s) => {
  const v = validateProposal(raw, s, { today: s.today, nowHour: s.nowHour });
  return { summary: String(raw.summary ?? '').slice(0, 200), ops: v.ops, errors: v.errors, status: v.ok ? 'proposed' : 'invalid' };
};

const REPAIR = { role: 'user', content: 'Your last answer was not valid JSON. Answer again with only the JSON object {"reply": ..., "proposal": ...}.' };

// One repair round for a non-JSON answer (live: deepseek once sent an empty body), in the same trace as the first call.
const ask = async (deps, chat, text, model) => {
  const s = deps.getState();
  const context = buildCoachContext(s, roadmapCtx(s), { notesOptIn: s.notesOptIn === true });
  const messages = buildCoachMessages({ context, history: historyOf(chat), message: text });
  const body = { model, json: true, promptVersion: COACH_VERSION, messages };
  const first = await deps.llm.call('coach.chat', body);
  if (first.ok || first.status !== 'json_invalid') return { r: first, parsed: first.ok ? parseCoach(first.json) : { ok: false }, repaired: false };
  const r = await deps.llm.call('coach.chat', { ...body, messages: [...messages, REPAIR], traceId: first.traceId, parentId: first.id });
  return { r, parsed: r.ok ? parseCoach(r.json) : { ok: false }, repaired: true };
};

const send = (deps) => async (text, model) => {
  if (!text.trim()) { deps.toast('Type a message first.'); return; }
  const before = currentChat(deps.getState()) ?? newChat(deps.now(), deps.makeId('chat'));
  const asked = addTurns(before, [{ id: deps.makeId('turn'), role: 'user', text: text.trim() }], deps.now());
  deps.put('chats', asked);
  deps.setState((s) => ({ coachModel: model, coach: { ...(s.coach ?? {}), status: 'running', error: null, chatId: asked.id } }));
  const { r, parsed, repaired } = await ask(deps, before, text.trim(), model);
  if (!parsed.ok) { setCoach(deps, { status: 'error', error: r.ok ? 'The coach answered without a reply.' : r.error ?? r.status }); return; }
  const proposal = parsed.proposal ? checked(parsed.proposal, deps.getState()) : null;
  deps.llm.outcome(r.id, { validator: proposal ? { ok: proposal.status === 'proposed', errors: proposal.errors, ops: proposal.ops.length } : { proposal: false } });
  const turn = { id: deps.makeId('turn'), role: 'coach', text: parsed.reply, model, callId: r.id, traceId: r.traceId, ms: r.ms, proposal, ...(repaired ? { repaired } : {}) };
  // The chat as it is now: the user may have applied or undone an earlier card while waiting (T12 grade D1).
  const latest = deps.getState().chats.find((c) => c.id === asked.id) ?? asked;
  await deps.put('chats', addTurns(latest, [turn], deps.now()));
  setCoach(deps, { status: 'idle' });
};

const findTurn = (s, chatId, turnId) => {
  const chat = s.chats.find((c) => c.id === chatId);
  return { chat, turn: chat?.turns.find((t) => t.id === turnId) };
};
const mark = (deps, chat, turnId, patch, outcome) => {
  deps.put('chats', updateTurn(chat, turnId, (t) => ({ ...t, proposal: { ...t.proposal, ...patch } }), deps.now()));
  const turn = chat.turns.find((t) => t.id === turnId);
  if (turn?.callId) deps.llm.outcome(turn.callId, { user: outcome });
};

// A half-saved apply is taken back, so a proposal is applied whole or not at all (T12 grade N2).
const rollback = async (deps, steps) => {
  const { puts, removes } = undoSteps(steps);
  await Promise.all([...puts.map((d) => deps.put('items', d)), ...removes.map((id) => deps.remove('items', id))]);
  deps.toast('Not applied: a change could not be saved, so the others were taken back.');
};

const apply = (deps) => async (chatId, turnId) => {
  const s = deps.getState();
  const { chat, turn } = findTurn(s, chatId, turnId);
  if (turn?.proposal?.status !== 'proposed') return;
  const v = validateProposal({ ops: turn.proposal.ops }, s, { today: s.today, nowHour: s.nowHour });
  if (!v.ok) { mark(deps, chat, turnId, { status: 'invalid', errors: v.errors }, { action: 'failed', errors: v.errors }); deps.toast(`Not applied: ${v.errors[0]}`); return; }
  const { writes, undo } = applyProposal(v.ops, s.items, deps.now(), () => deps.makeId('item'));
  const saved = await Promise.all(writes.map((w) => deps.put('items', w)));
  if (!saved.every(Boolean)) { await rollback(deps, undo.filter((_, i) => saved[i])); return; }
  mark(deps, chat, turnId, { status: 'applied', appliedAt: deps.now(), undo }, { action: 'applied', ops: v.ops.length });
  deps.toast(`Applied ${writes.length} change${writes.length === 1 ? '' : 's'}.`, () => undoTurn(deps)(chatId, turnId));
};

const undoTurn = (deps) => async (chatId, turnId) => {
  const { chat, turn } = findTurn(deps.getState(), chatId, turnId);
  if (turn?.proposal?.status !== 'applied') return;
  const { puts, removes } = undoSteps(turn.proposal.undo ?? []);
  await Promise.all([...puts.map((d) => deps.put('items', d)), ...removes.map((id) => deps.remove('items', id))]);
  mark(deps, findTurn(deps.getState(), chatId, turnId).chat ?? chat, turnId, { status: 'undone', undoneAt: deps.now() }, { action: 'undone' });
  deps.toast('Undone.');
};

const dismiss = (deps) => (chatId, turnId) => {
  const { chat, turn } = findTurn(deps.getState(), chatId, turnId);
  if (turn?.proposal?.status === 'proposed' || turn?.proposal?.status === 'invalid') mark(deps, chat, turnId, { status: 'dismissed' }, { action: 'dismissed' });
};

export const createCoachActions = (deps) => ({
  send: send(deps),
  apply: apply(deps),
  undo: undoTurn(deps),
  dismiss: dismiss(deps),
  newChat: () => setCoach(deps, { chatId: 'new', status: 'idle', error: null }),
  openChat: (id) => setCoach(deps, { chatId: id, status: 'idle', error: null }),
});
