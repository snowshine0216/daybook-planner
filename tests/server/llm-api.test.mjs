// Integration: /api/llm and /api/traces over real HTTP, provider = local stub.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../server/main.mjs';

const stub = createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 4, completion_tokens: 2 } })); }); });
const dir = mkdtempSync(join(tmpdir(), 'daybook-llmapi-'));
let server;
let base;
const api = (path, init = {}) => fetch(`${base}${path}`, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
const post = (job, body) => api(`/api/llm/${job}`, { method: 'POST', body: JSON.stringify(body) });
const MSGS = [{ role: 'user', content: 'hi' }];

before(async () => {
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${stub.address().port}/chat/completions`;
  const registry = { 'deepseek-flash': { provider: 'deepseek', url, keyEnv: 'K', model: 'deepseek-flash', extra: {} }, 'qwen3.8-flash': { provider: 'dashscope', url, keyEnv: 'NOPE', model: 'qwen3.8-flash', extra: {} } };
  server = await startServer({ port: 0, dataDir: dir, llm: { registry, env: { K: 'secret' } } });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise((r) => server.close(r)); await new Promise((r) => stub.close(r)); });

test('status lists models with key presence only (never values)', async () => {
  const s = await (await api('/api/llm/status')).json();
  assert.deepEqual(s.models.map((m) => [m.id, m.keyPresent]), [['deepseek-flash', true], ['qwen3.8-flash', false]]);
  assert.ok(!JSON.stringify(s).includes('secret'));
});

test('POST /api/llm/:job calls the gateway and the trace shows up in /api/traces', async () => {
  const r = await (await post('schedule.propose', { model: 'deepseek-flash', messages: MSGS, json: true, promptVersion: 'schedule@1' })).json();
  assert.equal(r.ok, true);
  assert.deepEqual(r.json, { ok: true });
  const list = await (await api('/api/traces')).json();
  const t = list.find((x) => x.id === r.id);
  assert.equal(t.job, 'schedule.propose');
  assert.equal(t.promptVersion, 'schedule@1');
  assert.equal(typeof t.cost.amount, 'number');
});

test('bad requests are rejected before any call', async () => {
  assert.equal((await post('bad job!', { model: 'deepseek-flash', messages: MSGS })).status, 400);
  assert.equal((await post('x', { model: 'deepseek-flash', messages: [] })).status, 400);
  assert.equal((await post('x', { model: 'deepseek-flash', messages: [{ role: 'user', content: 5 }] })).status, 400);
  assert.equal((await post('x', { model: 'nope', messages: MSGS })).status, 400);
});

test('outcome PATCH and labels PUT are folded into the trace', async () => {
  const r = await (await post('coach.chat', { model: 'deepseek-flash', messages: MSGS })).json();
  assert.equal((await api(`/api/traces/${r.id}/outcome`, { method: 'PATCH', body: JSON.stringify({ user: { action: 'dismissed' } }) })).status, 200);
  assert.equal((await api(`/api/traces/${r.id}/labels`, { method: 'PUT', body: JSON.stringify({ labels: ['tone'] }) })).status, 200);
  const t = (await (await api('/api/traces')).json()).find((x) => x.id === r.id);
  assert.deepEqual(t.outcome, { user: { action: 'dismissed' } });
  assert.deepEqual(t.labels, ['tone']);
  assert.equal((await api('/api/traces/nope/labels', { method: 'PUT', body: '{"labels":"x"}' })).status, 400);
});

test('malformed percent-encoding is a 4xx, never a crash (T2 grade B2)', async () => {
  assert.ok([400, 404].includes((await api('/api/llm/%E0')).status));
  assert.ok([400, 404].includes((await api('/api/traces/%E0/labels', { method: 'PUT', body: '{"labels":[]}' })).status));
  assert.ok([400, 404].includes((await api('/api/data/%E0')).status));
  assert.equal((await api('/api/health')).status, 200, 'server still alive');
});

test('labels for an unknown trace id → 404', async () => {
  assert.equal((await api('/api/traces/tr_nope/labels', { method: 'PUT', body: '{"labels":["x"]}' })).status, 404);
});

test('spans: POST /api/traces/spans (validated) and GET /api/traces/:traceId/spans (T2 grade S6)', async () => {
  const span = { traceId: 'pl_api', name: 'schedule.validate', kind: 'det', totalMs: 3, result: { violations: 0 } };
  assert.equal((await api('/api/traces/spans', { method: 'POST', body: JSON.stringify(span) })).status, 201);
  assert.equal((await api('/api/traces/spans', { method: 'POST', body: JSON.stringify({ ...span, traceId: '' }) })).status, 400);
  assert.equal((await api('/api/traces/spans', { method: 'POST', body: JSON.stringify({ ...span, totalMs: 'x' }) })).status, 400);
  const got = await (await api('/api/traces/pl_api/spans')).json();
  assert.deepEqual(got.map((s) => [s.name, s.totalMs, s.result.violations]), [['schedule.validate', 3, 0]]);
});

test('coach notes require current persisted opt-in before forwarding or tracing, including repair requests', async () => {
  const body = (planner) => ({ model: 'deepseek-flash', messages: [{ role: 'user', content: JSON.stringify({ planner, message: 'progress?' }) }] });
  const shared = body({ notesShared: true, notes: [{ text: 'PRIVATE-NOTE' }] });
  const count = async () => (await (await api('/api/traces')).json()).length;
  const prior = await count();
  assert.equal((await post('coach.chat', shared)).status, 403);
  assert.equal((await post('coach.chat', body({ notesShared: false, notes: [] }))).status, 403);
  assert.equal(await count(), prior);
  const save = (notesOptIn) => api('/api/data/settings/privacy', { method: 'PUT', body: JSON.stringify({ id: 'privacy', notesOptIn }) });
  await save(true);
  assert.equal((await post('coach.chat', shared)).status, 200);
  await save(false);
  const beforeRepair = await count();
  assert.equal((await post('coach.chat', { ...shared, messages: [...shared.messages, { role: 'user', content: 'Repair JSON' }], parentId: 'previous' })).status, 403);
  assert.equal(await count(), beforeRepair);
  assert.equal((await post('coach.chat', body({ notesShared: false }))).status, 200);
});
