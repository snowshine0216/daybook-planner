import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLlmClient } from '../../js/app/llm.js';

const recorder = (reply) => {
  const calls = [];
  const fetchFn = async (url, init = {}) => { calls.push({ url, ...init }); return reply(url, init); };
  return { calls, fetchFn };
};
const ok = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('call posts to the local gateway route for the job, never a provider', async () => {
  const r = recorder(() => ok({ ok: true, json: { a: 1 } }));
  const out = await createLlmClient(r.fetchFn).call('intake.parse', { model: 'deepseek-flash', messages: [] });
  assert.deepEqual(out, { ok: true, json: { a: 1 } });
  assert.equal(r.calls[0].url, '/api/llm/intake.parse');
  assert.equal(r.calls[0].method, 'POST');
  assert.deepEqual(JSON.parse(r.calls[0].body), { model: 'deepseek-flash', messages: [] });
});

test('network failure and non-JSON replies become {ok:false} results, never throws', async () => {
  const down = createLlmClient(async () => { throw new TypeError('Failed to fetch'); });
  assert.deepEqual(await down.call('x', {}), { ok: false, status: 'network_error', error: 'The local server is not reachable.' });
  const html = createLlmClient(async () => new Response('<html>', { status: 502 }));
  assert.deepEqual(await html.call('x', {}), { ok: false, status: 'http_error', error: 'HTTP 502' });
});

test('outcome PATCHes the trace and span POSTs a span; failures are swallowed (best effort)', async () => {
  const r = recorder(() => ok({ ok: true }));
  const c = createLlmClient(r.fetchFn);
  await c.outcome('tr_1', { user: { accepted: 3 } });
  await c.span({ traceId: 'pl_1', name: 'intake.review', kind: 'user', totalMs: 5 });
  assert.deepEqual(r.calls.map((x) => [x.method, x.url]), [['PATCH', '/api/traces/tr_1/outcome'], ['POST', '/api/traces/spans']]);
  assert.equal(await createLlmClient(async () => { throw new Error('x'); }).outcome('tr_1', {}), false);
});
