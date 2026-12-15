// "Next 7 days" panel of the Plan tab: arrange (LLM → checks → repair → fallback), review the proposal, accept.
import { esc } from '../lib/html.js';
import { horizonDates } from '../lib/availability.js';
import { checkSummary } from '../lib/schedule.js';
import { formatShort } from '../lib/format.js';
import { timeLabel } from '../lib/dates.js';
import { MODELS } from './plan-models.js';

const SOURCE = { llm: 'used as proposed', repaired: 'fixed in 1 repair round', fallback: 'rule-based fallback (the model’s plan broke the rules)', input: 'not sent: fix the input first' };
const options = (current) => MODELS.map(([v, label]) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(label)}</option>`).join('');

const sourceLine = (a) => {
  const ms = a.result.calls.reduce((t, c) => t + (c.ms ?? 0), 0);
  const failed = a.result.calls.find((c) => !c.ok);
  return `${esc(a.model)} · ${(ms / 1000).toFixed(1)}s · ${esc(SOURCE[a.result.source])}${failed ? ` · call ${esc(failed.status)}` : ''}`;
};

const checksList = (a) => `<ul class="checks" id="arrange-checks">${checkSummary(a.input, a.result.proposal, a.result.violations)
  .map((c) => `<li class="${c.ok ? 'ok' : 'bad'}" data-check="${esc(c.id)}">${c.ok ? '✓' : '✗'} ${esc(c.text)}</li>`).join('')}</ul>`;

const titleOf = (a, id) => a.input.pursuits.find((p) => p.id === id)?.title ?? id;
const dayColumn = (a, date) => {
  const blocks = a.result.proposal.blocks.filter((b) => b.date === date).sort((x, y) => x.slot - y.slot);
  return `<div class="wp-day"><b>${esc(formatShort(date))}</b>${blocks.map((b) =>
    `<span class="wp-block" data-pursuit="${esc(b.pursuitId)}">${esc(timeLabel(b.slot, b.hours))} ${esc(titleOf(a, b.pursuitId))}</span>`).join('') || '<small class="muted">—</small>'}</div>`;
};

const shortfall = (a) => (a.result.proposal.unscheduled ?? []).filter((u) => u.hours > 0)
  .map((u) => `<li>${esc(titleOf(a, u.pursuitId))}: ${u.hours}h short. ${esc(u.reason)}</li>`).join('');

const proposalBlock = (a) => {
  const n = a.result.proposal.blocks.length;
  const short = shortfall(a);
  return `<p class="muted" id="arrange-source">${sourceLine(a)}</p>${checksList(a)}
  <div class="week-proposal">${horizonDates(a.input).map((d) => dayColumn(a, d)).join('')}</div>
  ${short ? `<ul class="warnings" id="arrange-short">${short}</ul>` : ''}
  <div class="row">${a.result.source === 'input' ? '' : `<button type="button" class="btn accent" data-action="arrange-accept"${n ? '' : ' disabled'}>Add ${n} block${n === 1 ? '' : 's'} to my week</button>`}
  <button type="button" class="btn" data-action="arrange-discard">Discard</button></div>`;
};

const status = (a) => (a?.status === 'running' ? 'Asking the model, then checking every rule…' : a?.status === 'error' ? esc(a.error) : '');

export const planWeekPanel = ({ arrangement: a, planModel, planCap }) => `<section class="panel" id="arrange">
  <h2 class="sec">Next 7 days</h2>
  <p class="muted">The model proposes blocks for your pursuits. Code checks every rule; one repair round, then a rule-based fallback.</p>
  <div class="row">
    <label class="muted" for="plan-cap">Max hours a day</label><input id="plan-cap" type="number" min="1" max="12" value="${planCap}" class="num" data-keep>
    <label class="muted" for="plan-model">Model</label><select id="plan-model" data-keep>${options(planModel)}</select>
    <button type="button" class="btn primary" data-action="arrange-run"${a?.status === 'running' ? ' disabled' : ''}>Arrange my week</button>
    <span class="muted" role="status" id="arrange-status">${status(a)}</span>
  </div>
  ${a?.status === 'ready' ? proposalBlock(a) : ''}
</section>`;
