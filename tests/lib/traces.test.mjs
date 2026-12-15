import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { priceBand, costOf, normalizeUsage, buildTrace, foldTraces, traceDay } from '../../js/lib/traces.js';

const PRICES = JSON.parse(readFileSync(new URL('../../config/prices.json', import.meta.url), 'utf8'));
const ds = PRICES.models['deepseek-flash'];

test('priceBand: Beijing weekday 09-12 / 14-18 is peak, everything else off-peak', () => {
  assert.equal(priceBand(ds, '2026-12-16T02:30:00Z'), 'peak');      // Wed 10:30 Beijing
  assert.equal(priceBand(ds, '2026-12-16T04:30:00Z'), 'offpeak');   // Wed 12:30 Beijing (lunch)
  assert.equal(priceBand(ds, '2026-12-16T06:00:00Z'), 'peak');      // Wed 14:00 Beijing
  assert.equal(priceBand(ds, '2026-12-16T10:00:00Z'), 'offpeak');   // Wed 18:00 Beijing (end exclusive)
  assert.equal(priceBand(ds, '2026-12-19T02:30:00Z'), 'offpeak');   // Sat 10:30 Beijing
  assert.equal(priceBand(ds, '2026-12-15T17:30:00Z'), 'offpeak');   // Wed 01:30 Beijing (Tue in UTC)
  assert.equal(priceBand({ ...ds, peak: { ...ds.peak, holidays: ['2026-12-16'] } }, '2026-12-16T02:30:00Z'), 'offpeak');
  assert.equal(priceBand(PRICES.models['qwen3.8-flash'], '2026-12-16T02:30:00Z'), 'standard');
});

test('costOf prices uncached input, cached input and output separately (CNY)', () => {
  const usage = { input: 2000, inputCached: 1000, output: 3000, reasoning: 2500 };
  const peak = costOf(usage, 'deepseek-flash', PRICES, '2026-12-16T02:30:00Z');
  assert.equal(peak.currency, 'CNY');
  assert.equal(peak.band, 'peak');
  assert.equal(peak.priceVersion, '2026-12-15');
  assert.ok(Math.abs(peak.amount - (1000 * 2 + 1000 * 0.04 + 3000 * 8) / 1e6) < 1e-12, peak.amount);
  assert.deepEqual(peak.lines.map((l) => l.kind), ['input', 'inputCached', 'output']);
  const off = costOf(usage, 'deepseek-flash', PRICES, '2026-12-19T02:30:00Z');
  assert.ok(Math.abs(off.amount - peak.amount / 2) < 1e-12);
});

test('costOf flags estimates: unverified cached price, unknown model', () => {
  const q = costOf({ input: 100, inputCached: 50, output: 10, reasoning: 0 }, 'qwen3.8-flash', PRICES, '2026-12-16T02:30:00Z');
  assert.ok(Math.abs(q.amount - (50 * 0.8 + 50 * 0.8 + 10 * 2.7) / 1e6) < 1e-12);
  assert.equal(q.estimate, true);
  const none = costOf({ input: 1, inputCached: 0, output: 1, reasoning: 0 }, 'mystery', PRICES, '2026-12-16T02:30:00Z');
  assert.equal(none.amount, null);
  assert.match(none.reason, /no price/);
});

test('normalizeUsage reads DeepSeek and DashScope usage shapes', () => {
  assert.deepEqual(normalizeUsage({ prompt_tokens: 10, completion_tokens: 7, prompt_cache_hit_tokens: 4, prompt_cache_miss_tokens: 6, completion_tokens_details: { reasoning_tokens: 5 } }),
    { input: 10, inputCached: 4, output: 7, reasoning: 5 });
  assert.deepEqual(normalizeUsage({ prompt_tokens: 10, completion_tokens: 7, prompt_tokens_details: { cached_tokens: 3 } }),
    { input: 10, inputCached: 3, output: 7, reasoning: 0 });
  assert.deepEqual(normalizeUsage(undefined), { input: 0, inputCached: 0, output: 0, reasoning: 0 });
});

test('buildTrace has the spec fields and never carries secrets', () => {
  const t = buildTrace({
    id: 'tr_1', traceId: 'pl_1', parentId: null, at: '2026-12-16T02:30:00.000Z', job: 'schedule.propose', model: 'deepseek-flash', provider: 'deepseek',
    params: { temperature: 0.2 }, request: { messages: [{ role: 'user', content: 'hi' }] }, attempt: 1,
    response: { httpStatus: 200, text: '{}', reasoning: 'r', finishReason: 'stop' }, usageRaw: { prompt_tokens: 3, completion_tokens: 2 },
    timing: { ttfbMs: 5, totalMs: 9 }, status: 'ok', prices: PRICES, promptVersion: 'p@1',
  });
  assert.deepEqual(Object.keys(t), ['type', 'id', 'traceId', 'parentId', 'ts', 'job', 'promptVersion', 'appVersion', 'provider', 'model', 'params', 'request', 'response', 'usage', 'usageRaw', 'timing', 'attempt', 'cost', 'status', 'error', 'outcome', 'labels']);
  assert.equal(t.type, 'trace');
  assert.deepEqual(t.usage, { input: 3, inputCached: 0, output: 2, reasoning: 0 });
  assert.ok(!JSON.stringify(t).match(/Bearer|api_key|sk-/i));
});

test('foldTraces applies later outcome and label updates to their trace', () => {
  const folded = foldTraces([
    { type: 'trace', id: 'a', outcome: null, labels: [] },
    { type: 'trace', id: 'b', outcome: null, labels: [] },
    { type: 'outcome', id: 'a', outcome: { user: { action: 'accepted', edits: 2 } } },
    { type: 'outcome', id: 'a', outcome: { validator: { violations: [] } } },
    { type: 'labels', id: 'b', labels: ['timeout'] },
    { type: 'outcome', id: 'zzz', outcome: {} },
  ]);
  assert.deepEqual(folded.map((t) => [t.id, t.outcome, t.labels]), [
    ['a', { user: { action: 'accepted', edits: 2 }, validator: { violations: [] } }, []],
    ['b', null, ['timeout']],
  ]);
});

test('traceDay uses the local calendar day of the given offset', () => {
  assert.equal(traceDay('2026-12-15T17:30:00Z', 8), '2026-12-16');
  assert.equal(traceDay('2026-12-15T10:00:00Z', 8), '2026-12-15');
});

test('foldTraces applies updates even when they were read before their trace (clock skew across day files)', () => {
  const folded = foldTraces([
    { type: 'labels', id: 'a', labels: ['x'] },
    { type: 'trace', id: 'a', outcome: null, labels: [] },
  ]);
  assert.deepEqual(folded[0].labels, ['x']);
});

test('usage with more cached than input tokens is clamped (no negative cost lines)', () => {
  assert.deepEqual(normalizeUsage({ prompt_tokens: 5, completion_tokens: 1, prompt_cache_hit_tokens: 9 }), { input: 5, inputCached: 5, output: 1, reasoning: 0 });
});

test('a malformed price entry gives amount null with a reason, never a throw (T2 grade N5)', () => {
  const usage = normalizeUsage({ prompt_tokens: 10, completion_tokens: 5 });
  const broken = { ...PRICES, models: { ...PRICES.models, 'deepseek-flash': { ...ds, bands: {} } } };
  const c = costOf(usage, 'deepseek-flash', broken, '2026-12-16T02:30:00.000Z');
  assert.equal(c.amount, null);
  assert.match(c.reason, /price/);
  assert.equal(costOf(usage, 'deepseek-flash', undefined, '2026-12-16T02:30:00.000Z').amount, null);
});
