import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoachLock } from '../../js/io/coach-lock.js';

test('same proposal is exclusive until all async writes finish, another proposal is available', async () => {
  const held = new Set();
  const locks = { request: async (name, options, fn) => {
    assert.deepEqual(options, { ifAvailable: true });
    if (held.has(name)) return fn(null);
    held.add(name);
    try { return await fn({ name }); } finally { held.delete(name); }
  } };
  const lock = createCoachLock(locks);
  let release;
  const gate = new Promise((r) => { release = r; });
  let count = 0;
  const first = lock('chat:turn', async () => { await gate; count += 1; });
  assert.equal(await lock('chat:turn', async () => { count += 100; }), false);
  assert.equal(await lock('other:turn', async () => { count += 1; }), true);
  release();
  assert.equal(await first, true);
  assert.equal(await lock('chat:turn', async () => { count += 1; }), true);
  assert.equal(count, 3);
});

test('unavailable lock API fails closed and rejected operations release their lock', async () => {
  await assert.rejects(createCoachLock(null)('id', async () => {}), /supported browser/);
  let free = false;
  const lock = createCoachLock({ request: async (_name, _opts, fn) => {
    try { return await fn({}); } finally { free = true; }
  } });
  await assert.rejects(lock('id', async () => { throw Error('write failed'); }), /write failed/);
  assert.equal(free, true);
});
