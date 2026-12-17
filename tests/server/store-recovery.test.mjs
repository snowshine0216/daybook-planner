// Temporary-store crash & stale-lock recovery tests (C12, D4). Never touches data/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFsStore } from '../../server/store-fs.mjs';

test('crash before rename preserves prior committed data and retry succeeds cleanly (C12)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-rec-'));
  try {
    const seed = createFsStore({ dir, today: () => '2026-12-17' });
    await seed.put('items', { id: 'i1', title: 'Saved before crash' });
    const crashing = createFsStore({
      dir, today: () => '2026-12-17',
      onWriteStage: (stage) => { if (stage === 'before-rename') throw new Error('simulated crash'); },
    });
    await assert.rejects(() => crashing.put('items', { id: 'i2', title: 'Lost mid-write' }), /simulated crash/);
    assert.ok(readdirSync(dir).some((f) => f.endsWith('.tmp')), 'temp file left by crash before rename');
    const reopened = createFsStore({ dir, today: () => '2026-12-17' });
    assert.deepEqual((await reopened.list('items')).map((x) => x.id), ['i1']);
    await reopened.put('items', { id: 'i2', title: 'Retried cleanly' });
    assert.deepEqual((await reopened.list('items')).map((x) => x.id), ['i1', 'i2']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('stale lock left by a dead process is reclaimed automatically on next write (C12)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-stale-'));
  try {
    mkdirSync(join(dir, '.data.lock'), { recursive: true });
    writeFileSync(join(dir, '.data.lock', 'owner.json'), JSON.stringify({ pid: 999999, at: Date.now() }));
    const store = createFsStore({ dir, today: () => '2026-12-17' });
    await store.put('items', { id: 'i1', title: 'Recovered after stale lock' });
    assert.deepEqual((await store.list('items')).map((x) => x.id), ['i1']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('interrupted replaceAll keeps pre-replace snapshot intact and allows safe retry (C12)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-rep-'));
  try {
    const base = createFsStore({ dir, today: () => '2026-12-17', stamp: () => '2026-12-17T12-00-00Z' });
    await base.put('items', { id: 'orig', title: 'Original' });
    let writes = 0;
    const partial = createFsStore({
      dir, today: () => '2026-12-17', stamp: () => '2026-12-17T12-01-00Z',
      onWriteStage: (stage) => { if (stage === 'before-rename' && ++writes === 2) throw new Error('disk interrupt'); },
    });
    const next = { goals: [{ id: 'g1' }], milestones: [], pursuits: [], weekTargets: [], items: [{ id: 'new1' }] };
    await assert.rejects(() => partial.replaceAll(next), /disk interrupt/);
    assert.ok(readdirSync(join(dir, 'snapshots')).some((d) => d.startsWith('replace-')));
    const retry = createFsStore({ dir, today: () => '2026-12-17', stamp: () => '2026-12-17T12-02-00Z' });
    await retry.replaceAll(next);
    assert.deepEqual((await retry.list('items')).map((x) => x.id), ['new1']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
