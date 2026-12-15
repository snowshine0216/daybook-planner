// Traces screen (T9): KPIs, filters, cost by job × model, label counts, the call list and one call's detail.
import { esc } from '../lib/html.js';
import { kpis, filterTraces, costByJobModel, labelCounts, outcomeOf, OUTCOMES } from '../lib/trace-stats.js';
import { traceDetail } from './trace-detail.js';

const yuan = (n) => (n == null ? '—' : `¥${Number(n).toFixed(4)}`);
const secs = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)}s`);
export const localTime = (iso) => new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(5, 16).replace('T', ' ');
const distinct = (list, key) => [...new Set(list.map(key).filter(Boolean))].sort();

const kpiBar = (k) => `<div class="kpis">${[['calls', 'Calls', k.calls], ['cost-total', 'Total cost', yuan(k.costTotal)], ['cost-today', 'Cost today', yuan(k.costToday)], ['cost-month', 'This month', yuan(k.costMonth)],
  ['p50', 'p50', secs(k.p50)], ['p95', 'p95', secs(k.p95)], ['error-rate', 'Errors', `${Math.round(k.errorRate * 100)}%`]]
  .map(([id, label, v]) => `<div class="kpi"><small class="muted">${label}</small><b data-kpi="${id}">${esc(v)}</b></div>`).join('')}</div>`;

const select = (name, label, values, current) => `<label class="muted">${label} <select data-trace-filter="${name}" data-keep><option value="">all</option>${values
  .map((v) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
const filterBar = (all, f) => `<div class="row trace-filters">
  ${select('job', 'Job', distinct(all, (t) => t.job), f.job)}${select('model', 'Model', distinct(all, (t) => t.model), f.model)}
  ${select('status', 'Status', ['ok', 'error', ...distinct(all, (t) => (t.status === 'ok' ? null : t.status))], f.status)}
  ${select('outcome', 'Outcome', OUTCOMES, f.outcome)}${select('label', 'Label', distinct(all.flatMap((t) => t.labels ?? []), (l) => l), f.label)}
  <label class="muted">From <input type="date" data-trace-filter="from" value="${esc(f.from ?? '')}"></label>
  <label class="muted">To <input type="date" data-trace-filter="to" value="${esc(f.to ?? '')}"></label>
  <a class="btn small" id="trace-export" href="/api/traces/export?${esc(new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString())}" download>Export JSONL</a></div>`;

const table = (id, heads, rows) => `<table class="ptable" id="${id}"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
const byJob = (list) => table('trace-cost', ['Job', 'Model', 'Calls', 'Cost', 'p50'], costByJobModel(list)
  .map((r) => `<tr><td>${esc(r.job)}</td><td>${esc(r.model)}</td><td>${r.calls}</td><td>${yuan(r.cost)}</td><td>${secs(r.p50)}</td></tr>`));
const labels = (list) => { const rows = labelCounts(list); return rows.length ? table('trace-labels', ['Label', 'Count', 'Job', 'Model'], rows
  .map((r) => `<tr><td>${esc(r.label)}</td><td>${r.count}</td><td>${esc(r.job)}</td><td>${esc(r.model)}</td></tr>`)) : '<p class="muted">No labels yet. Open a call and name what went wrong.</p>'; };

const row = (open) => (t) => `<tr class="trace-row${open?.id === t.id ? ' open' : ''}${t.status === 'ok' ? '' : ' bad'}" data-action="trace-open" data-id="${esc(t.id)}">
  <td>${esc(localTime(t.ts))}</td><td>${esc(t.job)}</td><td>${esc(t.model)}</td><td>${esc(t.status)}</td><td>${secs(t.timing?.totalMs)}</td><td>${yuan(t.cost?.amount)}</td>
  <td>${esc(outcomeOf(t))}</td><td>${(t.labels ?? []).map((l) => `<span class="t-label">${esc(l)}</span>`).join(' ')}</td></tr>`;
const callList = (list, open) => table('trace-list', ['Time', 'Job', 'Model', 'Status', 'Latency', 'Cost', 'Outcome', 'Labels'], [...list].reverse().map(row(open)));

export const tracesView = ({ traces, filters, open, status, today }) => {
  if (status === 'loading') return '<p class="empty big">Loading traces…</p>';
  if (!traces.length) return '<p class="empty big">No LLM calls yet. Every call the app makes will show up here with its time and cost.</p>';
  const list = filterTraces(traces, filters);
  return `<div class="plan traces-page"><section class="panel">${kpiBar(kpis(list, today))}${filterBar(traces, filters)}</section>
  ${open ? traceDetail(traces.find((t) => t.id === open.id), open) : ''}
  <section class="panel"><h2 class="sec">Calls (${list.length})</h2><div class="table-wrap">${callList(list, open)}</div></section>
  <div class="trace-sums"><section class="panel"><h2 class="sec">Cost by job × model</h2>${byJob(list)}</section>
  <section class="panel"><h2 class="sec">Failure labels by job × model</h2>${labels(list)}</section></div></div>`;
};
