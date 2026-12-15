// Traces screen (T9): KPIs, filters, cost by job × model, label counts, list, detail (waterfall, messages, raw / parsed,
// violations, cost lines, labels, promote), JSONL export link carrying the filters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tracesView } from '../../js/views/traces.js';

const T = (id, extra = {}) => ({ type: 'trace', id, traceId: `pl_${id}`, ts: '2026-12-16T02:00:00.000Z', job: 'schedule.propose', model: 'deepseek-flash',
  status: 'ok', timing: { totalMs: 1200 }, cost: { currency: 'CNY', amount: 0.0123, lines: [{ kind: 'input', tokens: 100, rate: 2, amount: 0.0002 }] },
  request: { messages: [{ role: 'system', content: 'You plan.' }, { role: 'user', content: '{"today":"2026-12-16"}' }] },
  response: { text: '{"blocks":[]}', reasoning: 'thinking…' }, outcome: { validator: { ok: false, codes: ['cap'] } }, labels: ['cap-violation'], ...extra });
const LIST = [T('a'), T('b', { job: 'roadmap.breakdown', status: 'timeout', cost: { amount: null }, labels: [] })];
const view = (extra = {}) => tracesView({ traces: LIST, filters: {}, open: null, status: 'ready', today: '2026-12-16', ...extra });

test('KPIs, cost by job × model and label counts', () => {
  const html = view();
  assert.match(html, /data-kpi="calls">2</);
  assert.match(html, /data-kpi="cost-today">¥0\.0123</);
  assert.match(html, /data-kpi="error-rate">50%</);
  assert.match(html, /<td>schedule\.propose<\/td><td>deepseek-flash<\/td><td>1<\/td><td>¥0\.0123<\/td>/);
  assert.match(html, /<td>cap-violation<\/td><td>1<\/td>/);
});

test('filters are selects of the values present; the list shows filtered rows; export carries the filters', () => {
  const html = view({ filters: { job: 'roadmap.breakdown' } });
  assert.match(html, /<select data-trace-filter="job"[^>]*>[^]*<option value="roadmap\.breakdown" selected>/);
  assert.equal(html.split('<tr class="trace-row').length - 1, 1);
  assert.match(html, /href="\/api\/traces\/export\?job=roadmap\.breakdown"/);
  assert.match(html, /data-kpi="calls">1</, 'KPIs follow the filters');
});

test('detail: waterfall, messages, raw and parsed answer, violations, cost lines, labels, promote', () => {
  const open = { id: 'a', calls: [LIST[0]], spans: [{ spanId: 's1', name: 'schedule.validate', kind: 'det', ts: '2026-12-16T02:00:01.300Z', totalMs: 20 }] };
  const html = view({ open });
  assert.match(html, /id="trace-detail"/);
  assert.equal((html.match(/class="wf-row/g) ?? []).length, 2);
  assert.match(html, /You plan\./);
  assert.match(html, /<pre class="raw">\{&quot;blocks&quot;:\[\]\}<\/pre>/);
  assert.match(html, /<pre class="parsed">\{\n  &quot;blocks&quot;: \[\]\n\}<\/pre>/);
  assert.match(html, /cap/);
  assert.match(html, /<td>input<\/td><td>100<\/td>/);
  assert.match(html, /data-action="trace-label-del" data-id="a" data-label="cap-violation"/);
  assert.match(html, /<form id="trace-label-form" data-id="a"/);
  assert.match(html, /data-action="trace-promote" data-id="a"/);
});

test('loading and empty states', () => {
  assert.match(tracesView({ traces: [], filters: {}, open: null, status: 'loading', today: '2026-12-16' }), /Loading traces/);
  assert.match(tracesView({ traces: [], filters: {}, open: null, status: 'ready', today: '2026-12-16' }), /No LLM calls yet/);
});

test('T9 grade S1/S2: each call has a focusable open button; the summary tables scroll inside their panel', () => {
  const html = view();
  assert.match(html, /<button type="button" class="link-btn" data-action="trace-open" data-id="a" aria-label="Open schedule\.propose call at [\d :-]+">/);
  assert.match(html, /<div class="table-wrap"><table class="ptable" id="trace-cost">/);
  assert.match(html, /<div class="table-wrap"><table class="ptable" id="trace-labels">/);
});

test('T9 grade S3/N6/N10: odd values never throw: string cost, string latency, missing fields, empty answer', () => {
  const odd = T('c', { cost: { amount: '0.03', lines: [{ kind: 'input', tokens: 5, rate: 2, amount: '0.00001' }] }, timing: { totalMs: 'slow' }, response: { text: '' }, appVersion: '', promptVersion: null });
  const html = view({ traces: [odd], open: { id: 'c', calls: [odd], spans: [] } });
  assert.match(html, /Total ¥0\.030000/);
  assert.match(html, /<td>0\.000010<\/td>/);
  assert.doesNotMatch(html, /NaN/);
  assert.doesNotMatch(html, /· ·/);
  assert.match(html, /<pre class="raw">\(no answer\)<\/pre>/);
});
