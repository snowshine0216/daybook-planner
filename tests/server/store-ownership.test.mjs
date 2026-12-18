import test from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createFsStore } from '../../server/store-fs.mjs';

const writer = (dir, id, hold = '') => {
  const child = fork(new URL('../fixtures/store-writer.mjs', import.meta.url), [dir, id, hold], { silent: true });
  const messages = [];
  child.on('message', (m) => messages.push(m.stage));
  let stderr = '';
  child.stderr.on('data', (s) => { stderr += s; });
  const done = once(child, 'exit').then(([code, signal]) => ({ code, signal, stderr }));
  return { child, done, messages };
};
const waitStage = async (worker, stage) => {
  while (!worker.messages.includes(stage)) await once(worker.child, 'message');
};
const contendersReady = async (workers) => {
  await Promise.all(workers.map((w) => waitStage(w, 'attempting')));
  await sleep(60);
};
const assertAck = async (w) => assert.equal((await w.done).code, 0);
const contents = async (dir) => (await createFsStore({ dir, today: () => '2026-12-17' }).list('items')).map((d) => d.id).sort();

test('paused live owner outlasts staleMs; three writers retain every acknowledged record (D4)', { timeout: 10000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'daybook-owner-'));
  const workers = [];
  try {
    const a = writer(dir, 'a', 'hold'); workers.push(a);
    await waitStage(a, 'held');
    await sleep(60); // beyond injected 20ms stale threshold, before either contender starts
    const b = writer(dir, 'b'); const c = writer(dir, 'c'); workers.push(b, c);
    await contendersReady([b, c]);
    assert.equal(b.messages.includes('ack') || c.messages.includes('ack'), false, 'live owner must not be evicted');
    await writeFile(join(dir, 'resume-a'), 'go');
    await Promise.all(workers.map(assertAck));
    for (const id of ['a', 'b', 'c']) assert.equal(await readFile(join(dir, `ack-${id}`), 'utf8'), 'ack');
    assert.deepEqual(await contents(dir), ['a', 'b', 'c']);
  } finally {
    workers.forEach((w) => w.child.kill('SIGKILL'));
    await Promise.all(workers.map((w) => w.done));
    await rm(dir, { recursive: true, force: true });
  }
});

test('SIGKILL before rename releases ownership for two racing recovery writers (D4)', { timeout: 10000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'daybook-death-'));
  const workers = [];
  try {
    await createFsStore({ dir, today: () => '2026-12-17' }).put('items', { id: 'saved' });
    const a = writer(dir, 'unacked', 'hold'); workers.push(a);
    await waitStage(a, 'held');
    const b = writer(dir, 'b'); const c = writer(dir, 'c'); workers.push(b, c);
    a.child.kill('SIGKILL');
    assert.equal((await a.done).signal, 'SIGKILL');
    await Promise.all([b, c].map(assertAck));
    assert.deepEqual(await contents(dir), ['b', 'c', 'saved']);
  } finally {
    workers.forEach((w) => w.child.kill('SIGKILL'));
    await Promise.all(workers.map((w) => w.done));
    await rm(dir, { recursive: true, force: true });
  }
});

test('timed-out contender cannot release the owner; exceptions release only their own connection (D4)', async () => {
  const { withFsLock } = await import('../../server/fs-lock.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'daybook-timeout-'));
  let release;
  const held = new Promise((r) => { release = r; });
  let entered;
  const ready = new Promise((r) => { entered = r; });
  const owner = withFsLock(dir, async () => { entered(); await held; });
  try {
    await ready;
    for (let n = 0; n < 2; n += 1) {
      await assert.rejects(withFsLock(dir, async () => assert.fail('contender entered'), { timeoutMs: 15, retryMs: 2 }), { code: 'LOCK_TIMEOUT' });
    }
    release(); await owner;
    await assert.rejects(withFsLock(dir, async () => { throw new Error('task failed'); }), /task failed/);
    assert.equal(await withFsLock(dir, async () => 'recovered'), 'recovered');
  } finally { release(); await owner; await rm(dir, { recursive: true, force: true }); }
});
