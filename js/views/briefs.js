// Brief cards (T14) at the top of today's Day view. Pace, tasks and counts come from the facts (code); the written part is
// shown only when it passed the checks. The Sunday check-in carries next week as a proposal the user applies.
import { esc } from '../lib/html.js';
import { formatTime } from '../lib/format.js';
import { describeOp } from '../lib/proposals.js';
import { briefId, isLocked } from '../lib/briefs.js';

const TITLE = { morning: 'Morning brief', evening: 'Evening summary', weekly: 'Sunday check-in' };
const TAG = { on_track: 'ok', behind: 'bad', at_risk: 'bad' };
const btn = (action, label, id, cls = '') => `<button type="button" class="btn small ${cls}" data-action="${action}" data-brief="${esc(id)}">${label}</button>`;
const list = (titles) => titles.map((t) => `<li>${esc(t)}</li>`).join('');

const paceChip = (g) => `<span class="tag ${TAG[g.status] ?? ''}" data-pace="${esc(g.status)}">${esc(g.pace)}</span>`;
const goalLine = (g, extra = '') => `<li><b>${esc(g.title)}</b> ${paceChip(g)}${extra}</li>`;
const weekExtra = (g) => ` <small class="muted">${g.doneHoursThisWeek} / ${g.targetHoursThisWeek}h this week · ${g.targetHoursNextWeek}h next week</small>`;
const goalsList = (f) => (f.goals.length ? `<ul class="brief-goals">${f.goals.map((g) => goalLine(g, f.kind === 'weekly' ? weekExtra(g) : '')).join('')}</ul>` : '');

const BODY = {
  morning: (f) => `${f.top.length ? `<p><b>Start with</b></p><ol>${list(f.top)}</ol>` : '<p class="muted">Nothing timed is left for today.</p>'}
    <p class="muted">Overdue: ${f.overdue.count}${f.overdue.titles.length ? ` (${esc(f.overdue.titles.join(', '))})` : ''} · Inbox: ${f.inbox}</p>`,
  evening: (f) => `<p><b>Done today:</b> ${f.done.length} task${f.done.length === 1 ? '' : 's'}, ${f.doneHours}h${f.done.length ? ` (${esc(f.done.map((d) => d.title).join(', '))})` : ''}</p>
    ${f.open.length ? `<p class="muted">Still open: ${esc(f.open.map((b) => b.title).join(', '))}</p>` : ''}
    ${f.deferred.length ? `<p class="muted">Deferred: ${esc(f.deferred.map((d) => `${d.title} (${d.reason})`).join(', '))}</p>` : ''}<p class="muted">Notes today: ${f.notesToday}</p>`,
  weekly: () => '',
};

const STATE = { applied: 'Applied', undone: 'Undone', dismissed: 'Dismissed', invalid: 'Can’t be applied', applying: 'Applying…', undoing: 'Undoing…' };
// Left half-way (a closed tab, a failed write) and not running in this window: offer to finish or take back (D7).
const INTERRUPTED = { applying: (id) => `<span class="pstate bad">Apply was interrupted</span>${btn('brief-apply', 'Apply', id, 'primary')}${btn('brief-undo', 'Undo', id)}`,
  undoing: (id) => `<span class="pstate bad">Undo was interrupted</span>${btn('brief-undo', 'Undo', id)}` };
const proposalActions = (p, id, busy) => {
  if (INTERRUPTED[p.status] && !busy[id]) return INTERRUPTED[p.status](id);
  if (p.status === 'proposed') return `${btn('brief-apply', 'Apply', id, 'primary')}${btn('brief-dismiss', 'Dismiss', id)}`;
  if (p.status === 'applied') return `<span class="pstate ok">Applied</span>${btn('brief-undo', 'Undo', id)}`;
  if (p.status === 'invalid') return `<span class="pstate bad">${STATE.invalid}</span>${btn('brief-dismiss', 'Dismiss', id)}`;
  return `<span class="pstate">${STATE[p.status] ?? esc(p.status)}</span>`;
};
const proposalCard = (p, id, busy) => `<section class="proposal" data-proposal="${esc(id)}" data-status="${esc(p.status)}">
  <h3>Next week: ${esc(p.summary)}</h3><ul>${p.ops.map((o) => `<li>${esc(describeOp(o, {}))}</li>`).join('')}</ul>
  ${p.status === 'invalid' ? `<ul class="errors">${p.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
  <div class="row">${proposalActions(p, id, busy)}</div></section>`;

const written = (b) => (b.text ? `<p class="brief-text">${esc(b.text)}</p>`
  : `<p class="muted">The written part was left out: ${esc(b.checks?.problems?.[0] ?? 'no answer')}.</p>`);
// A pending record this tab is not running (the run ended with a reload or a closed tab) can be taken over. Only the current
// period's record is regenerated: last week's check-in, still shown on Monday, is not (D1); nor is an applied one.
const canRegen = (b, running, today) => !running[b.kind] && !isLocked(b) && (!today || b.id === briefId(b.kind, today));
const head = (b, running, today) => `<div class="row"><h2 class="sec">${TITLE[b.kind]}</h2>${b.model ? `<span class="tag ai">${esc(b.model)} · ${esc(formatTime(b.startedAt))}</span>` : ''}
  ${b.traceId ? '<a class="tag" href="#traces">trace</a>' : ''}<span class="spacer"></span>${canRegen(b, running, today) ? `<button type="button" class="btn small" data-action="brief-regen" data-kind="${b.kind}">Regenerate</button>` : ''}</div>`;

const card = (b, { running, today, busy }) => `<section class="panel brief" data-brief="${b.kind}" data-status="${esc(b.status)}">${head(b, running, today)}
  ${b.facts ? `${goalsList(b.facts)}${BODY[b.kind](b.facts)}` : ''}${b.status === 'pending' ? `<p class="muted" role="status">Writing your ${TITLE[b.kind].toLowerCase()}…</p>`
    : `${written(b)}${b.proposal ? proposalCard(b.proposal, b.id, busy) : ''}`}</section>`;

export const briefsView = ({ briefs, running = {}, today = null, busy = {} }) => (briefs.length
  ? `<div class="briefs">${briefs.map((b) => card(b, { running, today, busy })).join('')}</div>` : '');
