// Coach tab (T12): chat with the planning coach. Its changes arrive as proposal cards the user applies (or dismisses) and can undo.
import { esc } from '../lib/html.js';
import { describeOp } from '../lib/proposals.js';
import { MODELS } from './plan-models.js';

const options = (current) => MODELS.map(([v, label]) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(label)}</option>`).join('');
const btn = (action, label, chatId, t, cls = '') => `<button type="button" class="btn small ${cls}" data-action="${action}" data-chat="${esc(chatId)}" data-turn="${esc(t.id)}">${label}</button>`;

const STATE = { applied: 'Applied', undone: 'Undone', dismissed: 'Dismissed', invalid: 'Can’t be applied' };
const actionsOf = (p, chatId, t, busy) => {
  if (busy) return '<span class="pstate">Saving changes…</span>';
  if (p.status === 'applying') return `<span class="pstate">Apply was interrupted</span>${btn('coach-apply', 'Apply', chatId, t)}${btn('coach-undo', 'Undo', chatId, t)}`;
  if (p.status === 'undoing') return `<span class="pstate">Undo was interrupted</span>${btn('coach-undo', 'Undo', chatId, t)}`;
  if (p.status === 'proposed') return `${btn('coach-apply', 'Apply', chatId, t, 'primary')}${btn('coach-dismiss', 'Dismiss', chatId, t)}`;
  if (p.status === 'applied') return `<span class="pstate ok">Applied</span>${btn('coach-undo', 'Undo', chatId, t)}`;
  if (p.status === 'invalid') return `<span class="pstate bad">${STATE.invalid}</span>${btn('coach-dismiss', 'Dismiss', chatId, t)}`;
  return `<span class="pstate">${STATE[p.status] ?? esc(p.status)}</span>`;
};

const card = (p, chatId, t, titles, busy) => `<section class="proposal" data-proposal="${esc(t.id)}" data-status="${esc(p.status)}">
  <h3>Proposal: ${esc(p.summary || `${p.ops.length} change${p.ops.length === 1 ? '' : 's'}`)}</h3>
  <ul>${p.ops.map((o) => `<li>${esc(describeOp(o, titles))}</li>`).join('')}</ul>
  ${p.status === 'invalid' ? `<ul class="errors">${p.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
  <div class="row">${actionsOf(p, chatId, t, busy)}</div>
</section>`;

const meta = (t) => (t.role === 'coach' && t.model ? `<small class="muted">${esc(t.model)}${Number.isFinite(t.ms) ? ` · ${(t.ms / 1000).toFixed(1)} s` : ''}</small>` : '');
const turnHtml = (t, chatId, titles, busy) => `<article class="turn turn-${t.role === 'user' ? 'user' : 'coach'}" data-turn-id="${esc(t.id)}">
  <p>${esc(t.text)}</p>${meta(t)}${t.proposal ? card(t.proposal, chatId, t, titles, busy) : ''}
</article>`;

const EMPTY = '<p class="empty">Ask how you are doing on a goal, or ask it to plan or move tasks. It only proposes; you apply.</p>';
const status = (c) => (c?.status === 'running' ? '<p class="muted" role="status">Thinking…</p>'
  : c?.status === 'error' ? `<p class="error" role="status">The coach could not answer: ${esc(c.error)}</p>` : '<p class="muted" role="status"></p>');

const pastChats = (chats, current) => {
  const others = chats.filter((c) => c.id !== current?.id);
  return others.length ? `<label class="sr" for="coach-chats">Earlier chats</label><select id="coach-chats" data-coach-chat><option value="">Earlier chats…</option>${others
    .map((c) => `<option value="${esc(c.id)}">${esc(c.title || c.id)}</option>`).join('')}</select>` : '';
};

const sees = (notesShared) => `<aside class="panel coach-sees"><h2 class="sec">What the coach sees</h2>
  <p class="muted">Your goals with pace and hours, pursuits, and tasks from 7 days back to 7 days ahead, plus the inbox and overdue tasks.</p>
  <p class="muted">${notesShared ? 'Your notes are shared with the model.' : 'Note text is never sent to the model (the default).'}</p>
  <p class="muted">Every call is in Traces with its time and cost.</p></aside>`;

export const coachView = ({ chat, chats, coach, model, items, notesShared }) => {
  const titles = Object.fromEntries(items.map((i) => [i.id, i.title]));
  const running = coach?.status === 'running';
  return `<div class="coach-page"><section class="panel coach-chat">
  <div class="row"><h2 class="sec">${esc(chat?.title || 'New chat')}</h2><span class="spacer"></span>${pastChats(chats, chat)}<button type="button" class="btn small" data-action="coach-new">New chat</button></div>
  <div class="turns">${chat?.turns.length ? chat.turns.map((t) => turnHtml(t, chat.id, titles, coach?.busy?.[t.id])).join('') : EMPTY}</div>
  ${status(coach)}
  <form id="coach-form" class="coach-form" autocomplete="off">
    <label class="sr" for="coach-text">Message</label>
    <textarea id="coach-text" name="text" rows="3" maxlength="2000" placeholder="How am I doing on my thesis? · Plan tomorrow evening · Move my 9:00 task" data-keep></textarea>
    <div class="row"><label class="muted" for="coach-model">Model</label><select id="coach-model" name="model" data-keep>${options(model)}</select>
    <button class="btn primary" type="submit"${running ? ' disabled' : ''}>Send</button></div>
  </form></section>${sees(notesShared)}</div>`;
};
