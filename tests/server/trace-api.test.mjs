// Traces export and promote (T9) over real HTTP, provider = local stub. Promoted cases carry the input and no gold.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../server/main.mjs';

const stub = createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 4, completion_tokens: 2 } })); }); });
const dir = mkdtempSync(join(tmpdir(), 'daybook-traceapi-'));
const cases = join(dir, 'cases');
let server;
let base;
const api = (path, init = {}) => fetch(`${base}${path}`, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
const call = (job, content) => api(`/api/llm/${job}`, { method: 'POST', body: JSON.stringify({ model: 'deepseek-flash', messages: [{ role: 'user', content }], json: true }) }).then((r) => r.json());

before(async () => {
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${stub.address().port}/chat/completions`;
  const registry = { 'deepseek-flash': { provider: 'deepseek', url, keyEnv: 'K', model: 'deepseek-flash', extra: {} } };
  server = await startServer({ port: 0, dataDir: dir, casesDir: cases, llm: { registry, env: { K: 'secret' } } });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise((r) => server.close(r)); await new Promise((r) => stub.close(r)); });

test('JSONL export round-trips the folded traces and takes the same filters as the screen', async () => {
  const a = await call('schedule.propose', 'plan my week');
  await call('roadmap.breakdown', 'my roadmap');
  await api(`/api/traces/${a.id}/labels`, { method: 'PUT', body: JSON.stringify({ labels: ['cap-violation'] }) });
  const res = await api('/api/traces/export');
  assert.match(res.headers.get('content-type'), /application\/x-ndjson/);
  assert.match(res.headers.get('content-disposition'), /attachment; filename="daybook-traces-\d{4}-\d{2}-\d{2}\.jsonl"/);
  const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines, await (await api('/api/traces')).json());
  const labelled = (await (await api('/api/traces/export?label=cap-violation')).text()).trim().split('\n');
  assert.deepEqual(labelled.map((l) => JSON.parse(l).id), [a.id]);
  assert.equal((await (await api('/api/traces/export?job=nope')).text()), '');
});

test('promote writes an eval case with the input and no gold; again is a no-op; unknown id is 404', async () => {
  const [t] = await (await api('/api/traces?job=schedule.propose')).json().then((l) => l.filter((x) => x.job === 'schedule.propose'));
  const res = await (await api(`/api/traces/${t.id}/promote`, { method: 'POST', body: '{}' })).json();
  assert.equal(res.ok, true);
  const file = join(cases, readdirSync(cases)[0]);
  const c = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(c.input.messages, [{ role: 'user', content: 'plan my week' }]);
  assert.equal(c.job, 'schedule.propose');
  assert.equal(c.source.traceId, t.id);
  assert.ok(!('gold' in c) && !('expected' in c), 'gold is written separately (builder ≠ grader)');
  assert.equal((await (await api(`/api/traces/${t.id}/promote`, { method: 'POST', body: '{}' })).json()).existed, true);
  assert.equal(readdirSync(cases).length, 1);
  assert.equal((await api('/api/traces/tr_nope/promote', { method: 'POST', body: '{}' })).status, 404);
});

test('T9 grade N2: the labels API trims, drops blanks and duplicates, like the screen', async () => {
  const a = await call('schedule.propose', 'labels please');
  await api(`/api/traces/${a.id}/labels`, { method: 'PUT', body: JSON.stringify({ labels: ['', ' a ', 'a', '  ', 'b'] }) });
  const t = (await (await api('/api/traces')).json()).find((x) => x.id === a.id);
  assert.deepEqual(t.labels, ['a', 'b']);
});

test('T9 grade N11: a promoted case file name keeps only safe characters, inside the cases folder', async () => {
  const { caseFile } = await import('../../server/trace-api.mjs');
  assert.equal(caseFile('/c', { job: '../../etc/x', id: 'tr_1' }), join('/c', '.._.._etc_x--tr_1.json'));
});
