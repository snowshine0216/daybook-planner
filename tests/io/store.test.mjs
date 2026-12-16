import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServerStore, createLocalStore, openStore } from '../../js/io/store.js';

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

// Fake fetch whose writes hang until released: records the order writes reach the "server".
const gatedFetch = () => {
  const arrivals = [];
  const gates = [];
  const fn = async (url, init = {}) => {
    if (!init.method) return { ok: true, json: async () => [] };
    arrivals.push(JSON.parse(init.body).v);
    await new Promise((r) => gates.push(r));
    return { ok: true, json: async () => ({}) };
  };
  return { fn, arrivals, release: () => gates.shift()() };
};

test('writes to the same document are sent one after another, in order (T1 grade D1)', async () => {
  const { fn, arrivals, release } = gatedFetch();
  const store = createServerStore(fn);
  store.subscribe('items', () => {});
  await tick();
  const writes = [store.put('items', { id: 'x', v: 1 }), store.put('items', { id: 'x', v: 2 })];
  await tick();
  assert.deepEqual(arrivals, [1], 'second write waits for the first');
  release();
  await tick(); await tick();
  assert.deepEqual(arrivals, [1, 2]);
  release();
  await Promise.all(writes);
});

test('putIf (T14 grade M4): sends x-daybook-if-updated; 200 updates listeners and returns true, 409 reloads the truth and returns false', async () => {
  const sent = [];
  const db = { briefs: [{ id: 'b1', updatedAt: 'other' }] };
  const fn = async (url, init = {}) => {
    if (init.method === 'PUT') { sent.push(init.headers['x-daybook-if-updated']); return { ok: init.headers['x-daybook-if-updated'] === 'none' && !url.endsWith('/b1'), status: url.endsWith('/b1') ? 409 : 200, json: async () => ({}) }; }
    return { ok: true, json: async () => db[url.split('/')[3]] ?? [] };
  };
  const store = createServerStore(fn);
  const seen = [];
  store.subscribe('briefs', (docs) => seen.push(docs.map((d) => `${d.id}@${d.updatedAt}`)));
  await tick();
  assert.equal(await store.putIf('briefs', { id: 'b2', updatedAt: 'x' }, 'none'), true);
  assert.equal(await store.putIf('briefs', { id: 'b1', updatedAt: 'mine' }, 'none'), false);
  assert.deepEqual(sent, ['none', 'none']);
  assert.deepEqual(seen.at(-1), ['b1@other']);
});

test('local store putIf (T14 re-grade D4): compares with what is stored now, so a second tab on the same browser storage loses the claim', async () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const [a, b] = [createLocalStore(storage), createLocalStore(storage)];
  const seen = [];
  b.subscribe('briefs', (docs) => seen.push(docs.map((d) => d.id)));
  assert.equal(await a.putIf('briefs', { id: 'm', updatedAt: 't1' }, 'none'), true);
  assert.equal(await b.putIf('briefs', { id: 'm', updatedAt: 't2' }, 'none'), false);
  assert.deepEqual(seen.at(-1), ['m'], 'the losing tab now shows the stored record');
});
