// "Next 7 days" panel of the Plan tab: arrange (LLM → checks → repair → fallback), review the proposal, accept.
import { esc } from '../lib/html.js';
import { checkSummary } from '../lib/schedule.js';
import { pinsOf } from '../lib/plan-edit.js';
import { weekGrid } from './plan-grid.js';
import { MODELS } from './plan-models.js';

const SOURCE = { llm: 'used as proposed', repaired: 'fixed in 1 repair round', fallback: 'rule-based fallback (the model’s plan broke the rules)', input: 'not sent: fix the input first' };
const options = (current) => MODELS.map(([v, label]) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(label)}</option>`).join('');

const sourceLine = (a) => {
  const ms = a.result.calls.reduce((t, c) => t + (c.ms ?? 0), 0);
  const failed = a.result.calls.find((c) => !c.ok);
  return `${esc(a.model)} · ${(ms / 1000).toFixed(1)}s · ${esc(SOURCE[a.result.source])}${failed ? ` · call ${esc(failed.status)}` : ''}`;
};

// Red because of the user: caused only by pinned blocks, or green in the proposal as it came back (the baseline).
const yours = (a, c) => !c.ok && (c.yours || !(a.baseline ?? []).includes(c.id));
const checksList = (a) => `<ul class="checks" id="arrange-checks">${checkSummary({ ...a.input, pins: pinsOf(a.result.proposal) }, a.result.proposal, a.result.violations)
  .map((c) => ({ ...c, yours: yours(a, c) })).map((c) => `<li class="${c.ok ? 'ok' : 'bad'}${c.yours ? ' yours' : ''}" data-check="${esc(c.id)}">${c.ok ? '✓' : '✗'} ${esc(c.text)}${c.yours ? ' <small class="muted">(from your edit)</small>' : ''}</li>`).join('')}</ul>`;

const titleOf = (a, id) => a.input.pursuits.find((p) => p.id === id)?.title ?? id;

const shortfall = (a) => (a.result.proposal.unscheduled ?? []).filter((u) => u.hours > 0)
  .map((u) => `<li>${esc(titleOf(a, u.pursuitId))}: ${u.hours}h short. ${esc(u.reason)}</li>`).join('');

const acceptLabel = (a) => {
  const n = a.result.proposal.blocks.length;
  const warn = a.result.violations.length;
  return `${warn ? 'Add anyway: ' : 'Add '}${n} block${n === 1 ? '' : 's'} to my week${warn ? ` (${warn} warning${warn === 1 ? '' : 's'})` : ''}`;
};

const proposalBlock = (a, ctx) => {
  const short = shortfall(a);
  const open = a.result.source !== 'input';
  return `<p class="muted" id="arrange-source">${sourceLine(a)}${a.edited ? ' · edited by you' : ''}</p>${checksList(a)}
  ${open ? weekGrid(a, ctx) : ''}
  ${short ? `<ul class="warnings" id="arrange-short">${short}</ul>` : ''}
  <div class="row">${open ? `<button type="button" class="btn accent" data-action="arrange-accept"${a.result.proposal.blocks.length ? '' : ' disabled'}>${esc(acceptLabel(a))}</button>` : ''}
  <button type="button" class="btn" data-action="arrange-discard">Discard</button></div>`;
};

const status = (a) => (a?.status === 'running' ? 'Asking the model, then checking every rule…' : a?.status === 'error' ? esc(a.error) : '');

const pinCount = (a) => (a?.status === 'ready' ? a.result.proposal.blocks.filter((b) => b.pinned).length : 0);
const runLabel = (a) => (a?.status === 'ready' ? `Regenerate${pinCount(a) ? ` (keeps ${pinCount(a)} pinned)` : ''}` : 'Arrange my week');

export const planWeekPanel = ({ arrangement: a, planModel, planCap, today, nowHour }) => `<section class="panel" id="arrange">
  <h2 class="sec">Next 7 days</h2>
  <p class="muted">The model proposes blocks for your pursuits. Code checks every rule; one repair round, then a rule-based fallback.</p>
  <div class="row">
    <label class="muted" for="plan-cap">Max hours a day</label><input id="plan-cap" type="number" min="1" max="12" value="${planCap}" class="num" data-keep>
    <label class="muted" for="plan-model">Model</label><select id="plan-model" data-keep>${options(planModel)}</select>
    <button type="button" class="btn primary" data-action="arrange-run"${a?.status === 'running' ? ' disabled' : ''}>${runLabel(a)}</button>
    <span class="muted" role="status" id="arrange-status">${status(a)}</span>
  </div>
  ${a?.status === 'ready' ? proposalBlock(a, { today, nowHour }) : ''}
</section>`;
