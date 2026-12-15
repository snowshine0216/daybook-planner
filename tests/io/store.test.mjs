import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServerStore, openStore } from '../../js/io/store.js';

const fakeFetch = (db = {}, { fail = false } = {}) => {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined });
    if (fail && init.method) return { ok: false, status: 500, json: async () => ({}) };
    if (url === '/api/health') return { ok: true, json: async () => ({ ok: true, store: 'server' }) };
    const name = url.split('/')[3];
    return { ok: true, json: async () => db[name] ?? [] };
  };
  return { fn, calls };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

test('subscribe loads the collection from the server', async () => {
  const { fn } = fakeFetch({ items: [{ id: 'a' }] });
  const store = createServerStore(fn);
  const seen = [];
  store.subscribe('items', (docs, fromCache) => seen.push([docs, fromCache]));
  await tick();
  assert.deepEqual(seen, [[[{ id: 'a' }], false]]);
});

test('put and remove update listeners at once and call the API', async () => {
  const { fn, calls } = fakeFetch({ items: [{ id: 'a', t: 1 }] });
  const store = createServerStore(fn);
  const seen = [];
  store.subscribe('items', (docs) => seen.push(docs.map((d) => d.id)));
  await tick();
  await store.put('items', { id: 'b', t: 2 });
  await store.remove('items', 'a');
  assert.deepEqual(seen, [['a'], ['a', 'b'], ['b']]);
  assert.deepEqual(calls.slice(1).map((c) => [c.method, c.url]), [['PUT', '/api/data/items/b'], ['DELETE', '/api/data/items/a']]);
  assert.deepEqual(calls[1].body, { id: 'b', t: 2 });
});

test('a failed write reports an error and reloads the truth from the server', async () => {
  const { fn } = fakeFetch({ items: [{ id: 'a' }] }, { fail: true });
  const store = createServerStore(fn);
  const seen = [];
  const errors = [];
  store.subscribe('items', (docs) => seen.push(docs.map((d) => d.id)), (e) => errors.push(e));
  await tick();
  await store.put('items', { id: 'b' }).catch(() => {});
  await tick();
  assert.equal(errors.length, 1);
  assert.deepEqual(seen.at(-1), ['a']);
});

test('openStore prefers the local server when /api/health answers', async () => {
  const { fn } = fakeFetch();
  const opened = await openStore({ fetchFn: fn, win: {} });
  assert.equal(opened.store.kind, 'server');
  assert.match(opened.note, /this Mac/);
});

test('openStore falls back to browser storage without a server', async () => {
  const opened = await openStore({ fetchFn: async () => { throw new Error('offline'); }, win: { localStorage: null } });
  assert.equal(opened.store.kind, 'local');
});
