// Plan file server routes (T8): replace is a one-way door (typed REPLACE + snapshot first); merge asks for a snapshot first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../server/main.mjs';

const dir = mkdtempSync(join(tmpdir(), 'daybook-plan-api-'));
let server;
let base;
before(async () => { server = await startServer({ port: 0, dataDir: dir, today: () => '2026-12-16' }); base = `http://127.0.0.1:${server.address().port}`; });
after(() => new Promise((r) => server.close(r)));

const api = (path, init = {}) => fetch(`${base}${path}`, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
const put = (c, doc) => api(`/api/data/${c}/${doc.id}`, { method: 'PUT', body: JSON.stringify(doc) });
const replace = (collections, headers = {}) => api('/api/plan/replace', { method: 'POST', body: JSON.stringify({ collections }), headers });
const onDisk = (c) => JSON.parse(readFileSync(join(dir, `${c}.json`), 'utf8'));
const NEW = { goals: [{ id: 'goal-2', kind: 'outcome', title: 'New goal' }], milestones: [], pursuits: [], weekTargets: [], items: [] };

test('replace without the typed confirm is rejected and changes nothing', async () => {
  await put('goals', { id: 'goal-1', kind: 'outcome', title: 'Old goal' });
  assert.equal((await replace(NEW)).status, 403);
  assert.equal((await replace(NEW, { 'x-daybook-confirm': 'replace' })).status, 403);
  assert.equal((await replace(NEW, { 'x-daybook-confirm': 'DELETE' })).status, 403);
  assert.deepEqual(onDisk('goals').map((g) => g.id), ['goal-1']);
});

test('replace refuses collections outside the plan and documents without ids', async () => {
  const h = { 'x-daybook-confirm': 'REPLACE' };
  assert.equal((await replace({ ...NEW, notes: [] }, h)).status, 400);
  assert.equal((await replace({ ...NEW, goals: 'x' }, h)).status, 400);
  assert.equal((await replace({ ...NEW, goals: [{ title: 'no id' }] }, h)).status, 400);
  assert.equal((await replace({ ...NEW, goals: [NEW.goals[0], NEW.goals[0]] }, h)).status, 400, 'T8 grade N4: an id twice');
  assert.equal((await replace({ goals: NEW.goals }, h)).status, 400, 'T8 grade N4: all five plan lists, or nothing');
  assert.deepEqual(onDisk('goals').map((g) => g.id), ['goal-1']);
});

test('replace with REPLACE snapshots every collection first, then writes the lists', async () => {
  const res = await replace(NEW, { 'x-daybook-confirm': 'REPLACE' });
  assert.equal(res.status, 200);
  const { snapshot } = await res.json();
  assert.match(snapshot, /^replace-/);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'snapshots', snapshot, 'goals.json'), 'utf8')).map((g) => g.id), ['goal-1']);
  assert.deepEqual(onDisk('goals').map((g) => g.id), ['goal-2']);
  assert.deepEqual(onDisk('items'), []);
});

test('a merge snapshot is taken on request and named', async () => {
  const res = await api('/api/plan/snapshot', { method: 'POST', body: '{}' });
  assert.equal(res.status, 200);
  const { snapshot } = await res.json();
  assert.match(snapshot, /^merge-/);
  assert.ok(existsSync(join(dir, 'snapshots', snapshot, 'goals.json')));
  assert.ok(readdirSync(join(dir, 'snapshots')).length >= 2);
  assert.equal((await api('/api/plan/snapshot')).status, 404, 'GET is not a route');
});
