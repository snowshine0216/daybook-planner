// Integration: gateway + trace store against a local stub provider (no network).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGateway } from '../../server/llm.mjs';
import { createTraceStore } from '../../server/traces.mjs';

const PRICES = JSON.parse(readFileSync(new URL('../../config/prices.json', import.meta.url), 'utf8'));
const KEY = 'sk-test-secret-123';
const seen = [];
const flaky = { n: 0 };
const OK = { choices: [{ message: { content: '{"a":1}', reasoning_content: 'thinking' }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 10, completion_tokens: 5, prompt_cache_hit_tokens: 2, completion_tokens_details: { reasoning_tokens: 3 } } };
const reply = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
const MODES = {
  ok: (res) => reply(res, 200, OK),
  slow: (res) => setTimeout(() => reply(res, 200, OK), 400),
  flaky: (res) => { flaky.n += 1; return flaky.n === 1 ? reply(res, 500, { error: 'boom' }) : reply(res, 200, OK); },
  badjson: (res) => reply(res, 200, { ...OK, choices: [{ message: { content: 'not json' }, finish_reason: 'length' }] }),
  bad400: (res) => reply(res, 400, { error: { message: 'bad request' } }),
};
const stub = createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => { seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(Buffer.concat(chunks)) }); MODES[req.url.split('/')[1]](res); });
});
const dir = mkdtempSync(join(tmpdir(), 'daybook-llm-'));
let gw;

const registry = (base) => Object.fromEntries(Object.keys(MODES).map((m) => [m, { provider: 'stub', url: `${base}/${m}/chat/completions`, keyEnv: 'STUB_KEY', model: m, extra: {} }])
  .concat([['deepseek-flash', { provider: 'deepseek', url: `${base}/ok/chat/completions`, keyEnv: 'STUB_KEY', model: 'deepseek-flash', extra: {} }],
    ['nokey', { provider: 'stub', url: `${base}/ok/chat/completions`, keyEnv: 'MISSING_KEY', model: 'nokey', extra: {} }],
    ['qwen-nothink', { provider: 'dashscope', url: `${base}/ok/chat/completions`, keyEnv: 'STUB_KEY', model: 'qwen3.8-flash', extra: { enable_thinking: false } }]]));

before(async () => {
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${stub.address().port}`;
  gw = createGateway({ registry: registry(base), env: { STUB_KEY: KEY }, traces: createTraceStore({ dir }), prices: PRICES, timeoutMs: 150, now: () => '2026-12-16T02:30:00.000Z' });
});
after(() => new Promise((r) => stub.close(r)));

const ask = (model, extra = {}) => gw.call({ job: 'test.job', model, messages: [{ role: 'user', content: 'hi' }], json: true, ...extra });
const traces = async () => (await createTraceStore({ dir }).list());
const tracesOf = async (r) => (await traces()).filter((t) => t.traceId === r.traceId);

test('ok call: parsed JSON, usage, cost, one trace with the spec fields; key sent but never stored', async () => {
  const r = await ask('deepseek-flash');
  assert.equal(r.ok, true);
  assert.deepEqual(r.json, { a: 1 });
  assert.equal(seen.at(-1).auth, `Bearer ${KEY}`);
  assert.deepEqual(seen.at(-1).body.response_format, { type: 'json_object' });
  const [t] = await tracesOf(r);
  assert.equal(t.status, 'ok');
  assert.deepEqual(t.usage, { input: 10, inputCached: 2, output: 5, reasoning: 3 });
  assert.equal(t.cost.band, 'peak');
  assert.ok(Math.abs(t.cost.amount - (8 * 2 + 2 * 0.04 + 5 * 8) / 1e6) < 1e-12);
  assert.equal(t.response.reasoning, 'thinking');
  assert.ok(t.timing.totalMs >= 0 && t.timing.ttfbMs >= 0);
  const files = readdirSync(join(dir, 'traces'));
  assert.deepEqual(files, ['2026-12-16.jsonl']);
  assert.ok(!readFileSync(join(dir, 'traces', files[0]), 'utf8').includes(KEY), 'key must not reach the trace file');
});

test('timeout is retried once: two traces, both timeouts, same traceId', async () => {
  const r = await ask('slow');
  assert.equal(r.ok, false);
  assert.equal(r.status, 'timeout');
  assert.deepEqual((await tracesOf(r)).map((t) => [t.attempt, t.status]), [[1, 'timeout'], [2, 'timeout']]);
});

test('5xx then ok: retry succeeds, two traces', async () => {
  const r = await ask('flaky');
  assert.equal(r.ok, true);
  assert.deepEqual((await tracesOf(r)).map((t) => [t.attempt, t.status, t.response?.httpStatus]), [[1, 'http_error', 500], [2, 'ok', 200]]);
});

test('400 is not retried; bad JSON content is json_invalid (repair is the caller’s job)', async () => {
  const a = await ask('bad400');
  assert.deepEqual((await tracesOf(a)).map((t) => [t.status, t.response.httpStatus]), [['http_error', 400]]);
  assert.match(a.error, /bad request/);
  const b = await ask('badjson');
  assert.equal(b.status, 'json_invalid');
  assert.equal(b.text, 'not json');
  assert.deepEqual((await tracesOf(b)).map((t) => [t.status, t.response.finishReason]), [['json_invalid', 'length']]);
});

test('missing key: no network call, one no_key trace', async () => {
  const before = seen.length;
  const r = await ask('nokey');
  assert.equal(r.status, 'no_key');
  assert.equal(seen.length, before);
  assert.deepEqual((await tracesOf(r)).map((t) => t.status), ['no_key']);
});

test('qwen-nothink sends enable_thinking:false to the qwen model and prices as qwen3.8-flash', async () => {
  const r = await ask('qwen-nothink');
  assert.equal(seen.at(-1).body.model, 'qwen3.8-flash');
  assert.equal(seen.at(-1).body.enable_thinking, false);
  const [t] = await tracesOf(r);
  assert.equal(t.model, 'qwen-nothink');
  assert.equal(t.cost.band, 'standard');
});

test('unknown model is rejected without a call or a trace', async () => {
  const n = (await traces()).length;
  const r = await ask('nope');
  assert.equal(r.status, 'unknown_model');
  assert.equal((await traces()).length, n);
});

test('outcome and label updates fold onto the trace; parentId links a repair to its call', async () => {
  const first = await ask('ok');
  const repair = await ask('ok', { traceId: first.traceId, parentId: first.id, job: 'test.repair' });
  const store = createTraceStore({ dir });
  await store.update(first.id, 'outcome', { validator: { violations: ['cap'] }, repairedBy: repair.id });
  await store.update(first.id, 'labels', ['cap-violation']);
  const all = await tracesOf(first);
  assert.deepEqual(all.map((t) => [t.job, t.parentId]), [['test.job', null], ['test.repair', first.id]]);
  assert.deepEqual(all[0].outcome, { validator: { violations: ['cap'] }, repairedBy: repair.id });
  assert.deepEqual(all[0].labels, ['cap-violation']);
});
