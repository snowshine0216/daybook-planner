// Integration: real HTTP server on a temp data dir.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../server/main.mjs';

const dir = mkdtempSync(join(tmpdir(), 'daybook-api-'));
const clock = { day: '2026-12-15' };
let server;
let base;
const boot = async () => { server = await startServer({ port: 0, dataDir: dir, today: () => clock.day }); base = `http://127.0.0.1:${server.address().port}`; };
const stop = () => new Promise((r) => server.close(r));
const api = (path, init = {}) => fetch(`${base}${path}`, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
const put = (c, doc) => api(`/api/data/${c}/${encodeURIComponent(doc.id)}`, { method: 'PUT', body: JSON.stringify(doc) });
const onDisk = (c) => JSON.parse(readFileSync(join(dir, `${c}.json`), 'utf8'));

before(boot);
after(stop);

test('health + static still served', async () => {
  assert.deepEqual(await (await api('/api/health')).json(), { ok: true, store: 'server' });
  assert.equal((await api('/')).status, 200);
});

test('PUT then GET round-trips and lands on disk', async () => {
  assert.deepEqual(await (await api('/api/data/items')).json(), []);
  assert.equal((await put('items', { id: 'item-1', title: 'A' })).status, 200);
  assert.deepEqual(await (await api('/api/data/items')).json(), [{ id: 'item-1', title: 'A' }]);
  assert.deepEqual(onDisk('items'), [{ id: 'item-1', title: 'A' }]);
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith('.tmp')), [], 'no temp files left behind');
});

test('rejects bad requests', async () => {
  assert.equal((await api('/api/data/items/item-2', { method: 'PUT', body: '{"id":"other"}' })).status, 400);
  assert.equal((await api('/api/data/items/item-2', { method: 'PUT', body: '{nope' })).status, 400);
  assert.equal((await api('/api/data/secrets')).status, 404);
  assert.equal((await api('/api/data/items/..%2F..%2Fx', { method: 'PUT', body: '{"id":"../../x"}' })).status, 400);
});

test('20 concurrent writes all survive', async () => {
  await Promise.all(Array.from({ length: 20 }, (_, i) => put('notes', { id: `n-${i}`, text: String(i) })));
  assert.equal(onDisk('notes').length, 20);
});

test('DELETE one document', async () => {
  await put('goals', { id: 'g-1' });
  assert.equal((await api('/api/data/goals/g-1', { method: 'DELETE' })).status, 200);
  assert.deepEqual(onDisk('goals'), []);
});

test('bulk delete needs the confirm token and leaves a trash copy (one-way door)', async () => {
  assert.equal((await api('/api/data/items', { method: 'DELETE' })).status, 403);
  assert.equal(onDisk('items').length, 1, 'refused delete changed nothing');
  assert.equal((await api('/api/data/items', { method: 'DELETE', headers: { 'x-daybook-confirm': 'DELETE' } })).status, 200);
  assert.deepEqual(onDisk('items'), []);
  const trash = readdirSync(join(dir, 'trash'));
  assert.equal(trash.length, 1);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'trash', trash[0], 'items.json'), 'utf8')), [{ id: 'item-1', title: 'A' }]);
});

test('first write of a day snapshots the previous state; keeps 30 days', async () => {
  assert.ok(existsSync(join(dir, 'snapshots', '2026-12-15')));
  Array.from({ length: 31 }, (_, i) => mkdirSync(join(dir, 'snapshots', `2026-10-${String(i + 1).padStart(2, '0')}`), { recursive: true }));
  clock.day = '2026-12-16';
  await put('items', { id: 'item-9', title: 'next day' });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'snapshots', '2026-12-16', 'notes.json'), 'utf8')).length, 20);
  assert.equal(existsSync(join(dir, 'snapshots', '2026-12-16', 'items.json')), true);
  assert.equal(readdirSync(join(dir, 'snapshots')).length, 30);
});

test('data survives a server restart', async () => {
  await stop();
  await boot();
  assert.deepEqual((await (await api('/api/data/items')).json()).map((d) => d.id), ['item-9']);
});

const rawRequest = (headers, method = 'GET', path = '/api/data/items') => new Promise((resolve) => {
  const req = request({ host: '127.0.0.1', port: server.address().port, path, method, headers }, (res) => { res.resume(); resolve(res.statusCode); });
  req.end();
});

test('rejects foreign Host and cross-site Origin (DNS rebinding guard, T1 grade D3)', async () => {
  assert.equal(await rawRequest({ host: 'evil.example' }), 403);
  assert.equal(await rawRequest({ host: 'evil.example' }, 'GET', '/'), 403);
  assert.equal(await rawRequest({ host: `localhost:${server.address().port}` }), 200);
  assert.equal(await rawRequest({ host: `127.0.0.1:${server.address().port}`, origin: 'https://evil.example' }, 'PUT', '/api/data/items/x'), 403);
});

test('an unreadable or non-list data file fails loudly and is left untouched (T1 grade D2/D4)', async () => {
  writeFileSync(join(dir, 'reviews.json'), '{"not":"a list"}');
  assert.equal((await api('/api/data/reviews')).status, 500);
  assert.equal((await put('reviews', { id: 'r1' })).status, 500);
  assert.equal(readFileSync(join(dir, 'reviews.json'), 'utf8'), '{"not":"a list"}');
  writeFileSync(join(dir, 'reviews.json'), '[{"id":"r0"');
  assert.equal((await put('reviews', { id: 'r1' })).status, 500);
  assert.equal(readFileSync(join(dir, 'reviews.json'), 'utf8'), '[{"id":"r0"');
});

// T14 grade M4: a conditional PUT (x-daybook-if-updated: <updatedAt of the copy you read> or "none") lands only if the stored
// document is still that copy, so two tabs cannot both claim one brief period.
test('conditional PUT: create-if-absent, then compare-and-swap on updatedAt; 409 when it changed', async () => {
  const cas = (doc, ifUpdated) => api(`/api/data/briefs/${doc.id}`, { method: 'PUT', body: JSON.stringify(doc), headers: { 'x-daybook-if-updated': ifUpdated } });
  assert.equal((await cas({ id: 'morning:2026-12-16', status: 'pending', updatedAt: 't1' }, 'none')).status, 200);
  assert.equal((await cas({ id: 'morning:2026-12-16', status: 'pending', updatedAt: 't2' }, 'none')).status, 409);
  assert.equal((await cas({ id: 'morning:2026-12-16', status: 'ready', updatedAt: 't3' }, 't2')).status, 409);
  assert.equal((await cas({ id: 'morning:2026-12-16', status: 'ready', updatedAt: 't3' }, 't1')).status, 200);
  assert.deepEqual(onDisk('briefs').map((b) => [b.id, b.status, b.updatedAt]), [['morning:2026-12-16', 'ready', 't3']]);
});

test('conditional PUT compares the revision id (rev) when the document has one, so two writes in the same millisecond differ', async () => {
  const cas = (doc, ifUpdated) => api(`/api/data/briefs/${doc.id}`, { method: 'PUT', body: JSON.stringify(doc), headers: { 'x-daybook-if-updated': ifUpdated } });
  assert.equal((await cas({ id: 'weekly:2026-W51', updatedAt: 'T', rev: 'r1' }, 'none')).status, 200);
  assert.equal((await cas({ id: 'weekly:2026-W51', updatedAt: 'T', rev: 'r2' }, 'T')).status, 409, 'the time alone is not the stamp');
  assert.equal((await cas({ id: 'weekly:2026-W51', updatedAt: 'T', rev: 'r2' }, 'r1')).status, 200);
  assert.equal((await cas({ id: 'weekly:2026-W51', updatedAt: 'T', rev: 'r3' }, 'r1')).status, 409);
});

test('malformed nested availability and recurrence documents get 400 without changing disk (D6)', async () => {
  const availability = { id: 'availability', byDay: { 1: [[9, 11]] } };
  const recurrence = { id: 'series-1', startDate: '2026-12-14', rule: { cadence: 'daily' } };
  assert.equal((await put('availability', availability)).status, 200);
  assert.equal((await put('recurrences', recurrence)).status, 200);
  const previous = ['availability', 'recurrences'].map((c) => readFileSync(join(dir, `${c}.json`), 'utf8'));
  assert.equal((await put('availability', { ...availability, byDay: { 1: 'bad' } })).status, 400);
  assert.equal((await put('recurrences', { ...recurrence, rule: null })).status, 400);
  assert.deepEqual(['availability', 'recurrences'].map((c) => readFileSync(join(dir, `${c}.json`), 'utf8')), previous);
});
