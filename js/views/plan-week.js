// "Next 7 days" panel of the Plan tab: arrange (LLM → checks → repair → fallback), review the proposal, accept.
import { esc } from '../lib/html.js';
import { checkSummary } from '../lib/schedule.js';
import { pinsOf } from '../lib/plan-edit.js';
import { weekGrid } from './plan-grid.js';
import { MODELS } from './plan-models.js';
import { availabilityOf, summarizeFreeTime } from '../lib/free-time.js';
import { DEFAULT_TEMPLATE } from '../lib/plan-flow.js';
import { freeTimeEditor } from './free-time-editor.js';

const SOURCE = { llm: 'used as proposed', repaired: 'fixed in 1 repair round', fallback: 'rule-based fallback (the model’s plan broke the rules)', input: 'not sent: fix the input first' };
// The fallback says why: the model never answered (timeout, error) or its answers failed the checks (T5 grade S7).
const sourceText = (a, failed) => (a.result.source === 'fallback' && a.result.reason === 'no_answer'
  ? `rule-based fallback: the model did not answer (${failed?.status ?? 'no answer'})` : SOURCE[a.result.source]);
const options = (current) => MODELS.map(([v, label]) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(label)}</option>`).join('');

const sourceLine = (a) => {
  const ms = a.result.calls.reduce((t, c) => t + (c.ms ?? 0), 0);
  const failed = a.result.calls.find((c) => !c.ok);
  return `${esc(a.model)} · ${(ms / 1000).toFixed(1)}s · ${esc(sourceText(a, failed))}${failed && a.result.reason !== 'no_answer' ? ` · call ${esc(failed.status)}` : ''}`;
};

// Red because of the user: caused only by pinned blocks, or green in the proposal as it came back (the baseline).
// Red because the week changed since (a task added elsewhere) says that instead (T5 re-grade NN1).
const yours = (a, c) => !c.ok && !(a.weekChanged ?? []).includes(c.id) && (c.yours || !(a.baseline ?? []).includes(c.id));
const why = (a, c) => (c.yours ? ' <small class="muted">(from your edit)</small>' : !c.ok && (a.weekChanged ?? []).includes(c.id) ? ' <small class="muted">(your week changed)</small>' : '');
// Messages from the checks use pursuit ids; the panel shows titles (T5 re-grade NN5).
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const named = (a, text) => a.input.pursuits.reduce((t, p) => t.replace(new RegExp(`(?<![\\w-])${escRe(p.id)}(?![\\w-])`, 'g'), p.title), text);
const checksList = (a) => `<ul class="checks" id="arrange-checks">${checkSummary({ ...a.input, pins: pinsOf(a.result.proposal) }, a.result.proposal, a.result.violations)
  .map((c) => ({ ...c, yours: yours(a, c) })).map((c) => `<li class="${c.ok ? 'ok' : 'bad'}${c.yours ? ' yours' : ''}" data-check="${esc(c.id)}">${c.ok ? '✓' : '✗'} ${esc(named(a, c.text))}${why(a, c)}</li>`).join('')}</ul>`;

const titleOf = (a, id) => a.input.pursuits.find((p) => p.id === id)?.title ?? id;

const shortfall = (a) => (a.result.proposal.unscheduled ?? []).filter((u) => u.hours > 0)
  .map((u) => `<li>${esc(titleOf(a, u.pursuitId))}: ${u.hours}h short. ${esc(u.reason)}</li>`).join('');

const acceptLabel = (a) => {
  const n = a.result.proposal.blocks.length;
  const warn = a.result.violations.length;
  return `${warn ? 'Add anyway: ' : 'Add '}${n} block${n === 1 ? '' : 's'} to my week${warn ? ` (${warn} warning${warn === 1 ? '' : 's'})` : ''}`;
};

// Pursuits not in this plan, and hours left for later weeks: said out loud, never dropped silently (T5 grade S3, S2).
const notes = (a) => [
  ...(a.overdue ?? []).map((p) => `“${p.title}” (due ${p.deadline}, ${p.remaining}h left) is past its deadline, so it is not planned. Extend the deadline to plan it.`),
  ...a.input.pursuits.filter((p) => p.laterHours).map((p) => `${p.title}: ${p.laterHours}h left for later weeks (due ${p.deadline}).`),
].map((t) => `<li>${esc(t)}</li>`).join('');

// Discard would also drop free-time edits not saved yet: it asks first (T6 grade N7).
const unsavedFree = (a) => Object.keys(a.free?.edits ?? {}).length > 0;

const proposalBlock = (a, ctx) => {
  const short = shortfall(a);
  const later = notes(a);
  const busy = a.status === 'accepting' || !a.result.proposal.blocks.length;
  const open = a.result.source !== 'input';
  return `<p class="muted" id="arrange-source">${sourceLine(a)}${a.edited ? ' · edited by you' : ''}</p>${checksList(a)}
  ${open ? weekGrid(a, ctx) : ''}
  ${short ? `<ul class="warnings" id="arrange-short">${short}</ul>` : ''}
  ${later ? `<ul class="muted" id="arrange-notes">${later}</ul>` : ''}
  <div class="row">${open ? `<button type="button" class="btn accent" data-action="arrange-accept"${busy ? ' disabled' : ''}>${esc(acceptLabel(a))}</button>` : ''}
  <button type="button" class="btn" data-action="arrange-discard"${unsavedFree(a) ? ' data-confirm="Discard the plan and your unsaved free time changes?"' : ''}>Discard</button></div>`;
};

const status = (a) => (a?.status === 'running' ? 'Asking the model (up to 2 min if it is slow), then checking every rule…' : a?.status === 'error' ? esc(a.error) : '');

const pinCount = (a) => (a?.status === 'ready' ? a.result.proposal.blocks.filter((b) => b.pinned).length : 0);
const runLabel = (a) => (a?.status === 'ready' ? `Regenerate${pinCount(a) ? ` (keeps ${pinCount(a)} pinned)` : ''}` : 'Arrange my week');

const freeBarSummary = ({ availability = [], today = '', freeEditorOpen = false, planCap, displayHours, editingFreeRange = null }) => {
  const free = availabilityOf(availability, DEFAULT_TEMPLATE);
  return `<div class="row ft-summary" id="plan-free-summary">
    <span class="muted"><strong>Free time:</strong> ${esc(summarizeFreeTime(free, today))}</span>
    <button type="button" class="chip-btn" data-action="plan-free-toggle">${freeEditorOpen ? 'Hide editor' : 'Edit schedule'}</button>
  </div>${freeEditorOpen ? freeTimeEditor({ availability, planCap, displayHours, today, prefix: 'plan', editingFreeRange }) : ''}`;
};

export const planWeekPanel = ({ arrangement: a, planModel, planCap, today, nowHour, availability = [], freeEditorOpen = false, displayHours, editingFreeRange = null }) => `<section class="panel" id="arrange">
  <h2 class="sec">Next 7 days</h2>
  <p class="muted">The model proposes blocks for your pursuits. Code checks every rule; one repair round, then a rule-based fallback.</p>
  ${freeBarSummary({ availability, today, freeEditorOpen, planCap, displayHours, editingFreeRange })}
  <div class="row">
    <label class="muted" for="plan-cap">Max hours a day</label><input id="plan-cap" type="number" min="1" max="12" value="${planCap}" class="num">
    <label class="muted" for="plan-model">Model</label><select id="plan-model" data-keep>${options(planModel)}</select>
    <button type="button" class="btn primary" data-action="arrange-run"${a?.status === 'running' ? ' disabled' : ''}>${runLabel(a)}</button>
    <span class="muted" role="status" id="arrange-status">${status(a)}</span>
  </div>
  ${a?.status === 'ready' || a?.status === 'accepting' ? proposalBlock(a, { today, nowHour, displayHours }) : ''}
</section>`;
