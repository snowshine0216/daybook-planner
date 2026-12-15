// One LLM call in full (T9): pipeline waterfall, messages, raw / parsed answer, reasoning, violations, cost lines, outcome,
// labels (open coding) and "Promote to eval case".
import { esc } from '../lib/html.js';
import { waterfall } from '../lib/trace-waterfall.js';
import { outcomeOf } from '../lib/trace-stats.js';

const n = (x) => (x !== null && x !== '' && Number.isFinite(Number(x)) ? Number(x) : null);
const secs = (ms) => (n(ms) === null ? '—' : `${(n(ms) / 1000).toFixed(2)}s`);
const fixed6 = (x) => (n(x) === null ? '—' : n(x).toFixed(6));
const pct = (x) => n(x) ?? 0;
const dots = (parts) => parts.filter(Boolean).join(' · ');
const pretty = (text) => { try { return JSON.stringify(JSON.parse(text), null, 2); } catch { return null; } };

const bars = (calls, spans, id) => {
  const w = waterfall(calls, spans);
  return `<div class="waterfall" aria-label="Pipeline timeline, ${secs(w.totalMs)} in all">${w.rows.map((r) => `<div class="wf-row ${esc(r.kind)}${r.id === id ? ' this' : ''}">
    <span class="wf-name">${esc(r.name)}${r.model ? ` <small class="muted">${esc(r.model)}</small>` : ''}</span>
    <span class="wf-track"><i style="margin-left:${pct(r.offsetPct)}%;width:${pct(r.widthPct)}%"></i></span><small class="wf-ms">+${secs(r.atMs)} · ${secs(r.ms)}</small></div>`).join('')}</div>`;
};

const messages = (t) => (t.request?.messages ?? []).map((m, i) => `<details${i === (t.request.messages.length - 1) ? ' open' : ''}><summary>${esc(m.role)}</summary><pre class="msg">${esc(m.content)}</pre></details>`).join('');
const violations = (o) => {
  const list = o?.validator?.violations ?? o?.validator?.codes ?? [];
  return list.length ? `<ul class="warnings" id="trace-violations">${list.map((v) => `<li>${esc(typeof v === 'string' ? v : v.message ?? JSON.stringify(v))}</li>`).join('')}</ul>` : '<p class="muted">No violations recorded.</p>';
};
const costLines = (c) => `<table class="ptable" id="trace-cost-lines"><thead><tr><th>Tokens</th><th>Count</th><th>¥ / M</th><th>¥</th></tr></thead><tbody>${(c?.lines ?? [])
  .map((l) => `<tr><td>${esc(l.kind)}</td><td>${l.tokens}</td><td>${l.rate}</td><td>${fixed6(l.amount)}</td></tr>`).join('')}</tbody></table>
  <p class="muted">${n(c?.amount) === null ? esc(c?.reason ?? 'not priced') : esc(dots([`Total ¥${fixed6(c.amount)}`, c.band, c.priceVersion && `prices ${c.priceVersion}`, c.estimate && 'estimate']))}</p>`;

const labelBox = (t) => `<div class="row trace-label-row">${(t.labels ?? []).map((l) => `<span class="t-label">${esc(l)} <button type="button" class="t-label-x" data-action="trace-label-del" data-id="${esc(t.id)}" data-label="${esc(l)}" aria-label="Remove label ${esc(l)}">✕</button></span>`).join('')}
  <form id="trace-label-form" data-id="${esc(t.id)}" class="row"><label class="sr" for="trace-label-input">New label</label><input id="trace-label-input" name="label" maxlength="60" placeholder="what went wrong, e.g. cap-violation (up to 60 characters)" data-keep>
  <button type="submit" class="btn small">Add label</button></form></div>`;

export const traceDetail = (t, open) => (!t ? '' : `<section class="panel" id="trace-detail">
  <div class="row"><h2 class="sec">${esc(t.job)} · ${esc(t.model)} · ${esc(t.status)}</h2><span class="spacer"></span>
  <button type="button" class="btn small" data-action="trace-promote" data-id="${esc(t.id)}">Promote to eval case</button>
  <button type="button" class="btn small" data-action="trace-close">Close</button></div>
  <p class="muted">${esc(dots([t.ts, `attempt ${t.attempt ?? 1}`, t.promptVersion || 'no prompt version', t.appVersion]))} · outcome <b>${esc(outcomeOf(t))}</b>${t.error ? ` · ${esc(t.error)}` : ''}</p>
  <h3 class="sub">Labels</h3>${labelBox(t)}
  <h3 class="sub">Pipeline</h3>${bars(open.calls, open.spans, t.id)}
  <h3 class="sub">Violations</h3>${violations(t.outcome)}
  <h3 class="sub">Messages</h3>${messages(t)}
  <h3 class="sub">Answer</h3><pre class="raw">${esc(t.response?.text || '(no answer)')}</pre>
  ${pretty(t.response?.text ?? '') ? `<details><summary>Parsed</summary><pre class="parsed">${esc(pretty(t.response.text))}</pre></details>` : ''}
  ${t.response?.reasoning ? `<details><summary>Reasoning</summary><pre class="msg">${esc(t.response.reasoning)}</pre></details>` : ''}
  <h3 class="sub">Cost</h3>${costLines(t.cost)}
  <details><summary>Outcome (raw)</summary><pre class="msg">${esc(JSON.stringify(t.outcome, null, 2))}</pre></details></section>`);
