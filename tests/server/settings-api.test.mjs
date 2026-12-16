// T16 settings API, using disposable data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../server/main.mjs';
import { COLLECTIONS } from '../../server/collections.mjs';

const fixture = async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'daybook-settings-'));
  const server = await startServer({ port: 0, dataDir: dir, llm: { env: {} } });
  t.after(async () => { await new Promise((r) => server.close(r)); await rm(dir, { recursive: true, force: true }); });
  const api = (path, method = 'GET', confirm) => fetch(`http://127.0.0.1:${server.address().port}/api/settings/${path}`, { method, headers: confirm ? { 'x-daybook-confirm': confirm } : {} });
  return { dir, api };
};
const seed = (dir) => Promise.all(COLLECTIONS.map((c) => writeFile(join(dir, `${c}.json`), JSON.stringify([{ id: c, title: 'Keep me' }]))));

test('status shows configured prices and key presence with exact trace bytes, never credentials', async (t) => {
  const { dir, api } = await fixture(t);
  assert.equal((await api('status')).status, 200);
  assert.equal((await (await api('status')).json()).traceBytes, 0);
  await mkdir(join(dir, 'traces'));
  const body = '{"text":"你好"}\n';
  await writeFile(join(dir, 'traces', '2026-12-16.jsonl'), body);
  const status = await (await api('status')).json();
  assert.equal(status.traceBytes, Buffer.byteLength(body));
  assert.deepEqual(status.prices, JSON.parse(await readFile(new URL('../../config/prices.json', import.meta.url))));
  assert.ok(status.models.length > 0);
  assert.ok(status.models.every((m) => m.keyPresent === false));
});

test('wipe requires exact DELETE and preserves a complete trash snapshot while retaining traces', async (t) => {
  const { dir, api } = await fixture(t);
  await seed(dir);
  await mkdir(join(dir, 'traces'));
  await writeFile(join(dir, 'traces', '2026-12-16.jsonl'), 'kept');
  for (const token of [undefined, 'delete', 'DELETE TRACES']) assert.equal((await api('data', 'DELETE', token)).status, 403);
  assert.equal((await api('data')).status, 404);
  const res = await api('data', 'DELETE', 'DELETE');
  assert.equal(res.status, 200);
  const { snapshot } = await res.json();
  assert.equal((await readdir(join(dir, 'trash'))).length, 1);
  for (const c of COLLECTIONS) {
    assert.deepEqual(JSON.parse(await readFile(join(dir, `${c}.json`))), []);
    assert.deepEqual(JSON.parse(await readFile(join(dir, 'trash', snapshot, `${c}.json`))), [{ id: c, title: 'Keep me' }]);
  }
  assert.equal(await readFile(join(dir, 'traces', '2026-12-16.jsonl'), 'utf8'), 'kept');
});

test('failed trash snapshot leaves all collections intact', async (t) => {
  const { dir, api } = await fixture(t);
  await seed(dir);
  await writeFile(join(dir, 'trash'), 'blocked');
  assert.equal((await api('data', 'DELETE', 'DELETE')).status, 500);
  for (const c of COLLECTIONS) assert.deepEqual(JSON.parse(await readFile(join(dir, `${c}.json`))), [{ id: c, title: 'Keep me' }]);
});

test('trace deletion requires exact DELETE TRACES and leaves planner collections intact', async (t) => {
  const { dir, api } = await fixture(t);
  await seed(dir);
  await mkdir(join(dir, 'traces'));
  await writeFile(join(dir, 'traces', '2026-12-16.jsonl'), 'trace');
  for (const token of [undefined, 'delete traces', 'DELETE']) assert.equal((await api('traces', 'DELETE', token)).status, 403);
  assert.equal((await api('traces', 'DELETE', 'DELETE TRACES')).status, 200);
  assert.equal((await (await api('status')).json()).traceBytes, 0);
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'notes.json'))), [{ id: 'notes', title: 'Keep me' }]);
});

test('wipe queues after pending writes and snapshots their results before clearing', async () => {
  const { createFsStore } = await import('../../server/store-fs.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'daybook-wipe-queue-'));
  try {
    const store = createFsStore({ dir, today: () => '2026-12-16' });
    const put = store.put('notes', { id: 'n', text: 'Saved before wipe' });
    const wipe = store.clearAll();
    await put;
    const snapshot = await wipe;
    assert.deepEqual(JSON.parse(await readFile(join(dir, 'trash', snapshot, 'notes.json'))), [{ id: 'n', text: 'Saved before wipe' }]);
    assert.deepEqual(await store.list('notes'), []);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
