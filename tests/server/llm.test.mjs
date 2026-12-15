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
  slowbody: (res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.write('{"choices":'); setTimeout(() => res.end(`${JSON.stringify(OK.choices)},"usage":{}}`), 400); },
  always500: (res) => reply(res, 503, { error: { message: 'overloaded' } }),
  nullbody: (res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('null'); },
  html: (res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<html>gateway</html>'); },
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
  gw = createGateway({ registry: registry(base), env: { STUB_KEY: KEY }, traces: createTraceStore({ dir }), prices: PRICES, timeoutMs: 150, retryDelayMs: 0, now: () => '2026-12-16T02:30:00.000Z' });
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
  await ask('qwen-nothink', { params: { enable_thinking: true } });
  assert.equal(seen.at(-1).body.enable_thinking, false, 'a request cannot turn thinking back on (T2 grade N10)');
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

test('timeout while the body is still streaming is a timeout, and is retried (T2 grade B1)', async () => {
  const r = await ask('slowbody');
  assert.equal(r.status, 'timeout');
  assert.deepEqual((await tracesOf(r)).map((t) => [t.attempt, t.status]), [[1, 'timeout'], [2, 'timeout']]);
});

test('5xx on both attempts: two http_error traces (T2 grade S2)', async () => {
  const r = await ask('always500');
  assert.deepEqual((await tracesOf(r)).map((t) => [t.status, t.response.httpStatus]), [['http_error', 503], ['http_error', 503]]);
  assert.match(r.error, /overloaded/);
});

test('a thrown network error is network_error, retried once, one trace each (T2 grade S2)', async () => {
  const boom = createGateway({ registry: registry('http://127.0.0.1:9'), env: { STUB_KEY: KEY }, traces: createTraceStore({ dir }), prices: PRICES, timeoutMs: 150, retryDelayMs: 0,
    fetchFn: async () => { throw new TypeError('fetch failed'); } });
  const r = await boom.call({ job: 'test.job', model: 'ok', messages: [{ role: 'user', content: 'hi' }] });
  assert.deepEqual((await tracesOf(r)).map((t) => t.status), ['network_error', 'network_error']);
});

test('a 200 with a null or non-JSON body is bad_response, not ok (T2 grade S3)', async () => {
  assert.equal((await ask('nullbody')).status, 'bad_response');
  assert.equal((await ask('html', { json: false })).status, 'bad_response');
});

test('params cannot override model, messages, stream or response_format (T2 grade S1)', async () => {
  await ask('ok', { params: { model: 'other', messages: [], stream: true, response_format: { type: 'text' }, temperature: 0.1, max_tokens: 50 } });
  const body = seen.at(-1).body;
  assert.equal(body.model, 'ok');
  assert.deepEqual(body.messages, [{ role: 'user', content: 'hi' }]);
  assert.equal(body.stream, undefined);
  assert.deepEqual(body.response_format, { type: 'json_object' });
  assert.equal(body.temperature, 0.1);
  assert.equal(body.max_tokens, 50);
});

test('trace time and price band come from when the call started, not when it ended (T2 grade N1)', async () => {
  const clock = { t: '2026-12-16T03:59:59.900Z' };                     // 11:59:59.9 Beijing: peak
  const slowFetch = async (...a) => { clock.t = '2026-12-16T04:00:00.500Z'; return fetch(...a); };  // ends 12:00:00.5: off-peak
  const g = createGateway({ registry: registry(`http://127.0.0.1:${stub.address().port}`), env: { STUB_KEY: KEY }, traces: createTraceStore({ dir }), prices: PRICES, retryDelayMs: 0, fetchFn: slowFetch, now: () => clock.t });
  const r = await g.call({ job: 'test.job', model: 'deepseek-flash', messages: [{ role: 'user', content: 'hi' }], json: true });
  const [t] = await tracesOf(r);
  assert.equal(t.ts, '2026-12-16T03:59:59.900Z');
  assert.equal(t.cost.band, 'peak');
});

test('provider error text is redacted before it is stored (T2 grade N3)', async () => {
  const leak = createGateway({ registry: registry('http://127.0.0.1:9'), env: { STUB_KEY: KEY }, traces: createTraceStore({ dir }), prices: PRICES, retryDelayMs: 0,
    fetchFn: async () => new Response(JSON.stringify({ error: { message: 'Incorrect API key provided: sk-abc123XYZ and ****ab12' } }), { status: 401 }) });
  const r = await leak.call({ job: 'test.job', model: 'ok', messages: [{ role: 'user', content: 'hi' }] });
  const stored = JSON.stringify(await tracesOf(r));
  assert.doesNotMatch(stored, /sk-abc123XYZ|\*{4}ab12/);
  assert.match(r.error, /\[redacted\]/);
});

test('a failed trace write does not lose the answer; it is reported as traceError (T2 grade N5)', async () => {
  const broken = { append: async () => { throw new Error('disk full'); } };
  const g = createGateway({ registry: registry(`http://127.0.0.1:${stub.address().port}`), env: { STUB_KEY: KEY }, traces: broken, prices: PRICES, retryDelayMs: 0 });
  const r = await g.call({ job: 'test.job', model: 'ok', messages: [{ role: 'user', content: 'hi' }], json: true });
  assert.equal(r.ok, true);
  assert.deepEqual(r.json, { a: 1 });
  assert.equal(r.traceError, 'disk full');
});

// T10 checkpoint (Snow, 2026-12-16): qwen's breakdown took longer than 60 s on 30 of 56 eval calls, so roadmap jobs
// (app and eval.*) get the long timeout; other jobs keep the short one.
test('roadmap breakdown and repair jobs get the long timeout; other jobs time out as before', async () => {
  const long = createGateway({ registry: registry(`http://127.0.0.1:${stub.address().port}`), env: { STUB_KEY: KEY }, traces: createTraceStore({ dir }), prices: PRICES,
    timeoutMs: 150, longTimeoutMs: 1000, retryDelayMs: 0 });
  const go = (job) => long.call({ job, model: 'slow', messages: [{ role: 'user', content: 'hi' }], json: true });
  assert.deepEqual([(await go('roadmap.breakdown')).status, (await go('eval.roadmap.repair')).status, (await go('schedule.propose')).status], ['ok', 'ok', 'timeout']);
});
