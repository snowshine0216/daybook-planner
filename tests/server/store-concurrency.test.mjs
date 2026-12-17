// Cross-process / multi-writer store concurrency tests (C11, D4). Uses temporary dirs only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createFsStore } from '../../server/store-fs.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;

const runWorker = (dir, prefix, count) => new Promise((resolve, reject) => {
  const code = `
    import { createFsStore } from '${join(ROOT, 'server/store-fs.mjs')}';
    const store = createFsStore({ dir: ${JSON.stringify(dir)}, today: () => '2026-12-17' });
    for (let i = 0; i < ${count}; i += 1) {
      await store.put('items', { id: '${prefix}-' + i, title: '${prefix} ' + i });
    }
  `;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: 'inherit' });
  child.on('exit', (c) => (c === 0 ? resolve() : reject(new Error(`worker exit ${c}`))));
});

test('two independent store instances writing disjoint docs concurrently lose zero updates (C11)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-conc-'));
  try {
    const a = createFsStore({ dir, today: () => '2026-12-17' });
    const b = createFsStore({ dir, today: () => '2026-12-17' });
    await Promise.all([
      ...Array.from({ length: 12 }, (_, i) => a.put('items', { id: `a-${i}`, title: `A${i}` })),
      ...Array.from({ length: 12 }, (_, i) => b.put('items', { id: `b-${i}`, title: `B${i}` })),
    ]);
    const list = await a.list('items');
    assert.equal(list.length, 24);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('two OS processes writing concurrently to a shared temp store lose zero updates (C11)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-proc-'));
  try {
    await Promise.all([runWorker(dir, 'p1', 10), runWorker(dir, 'p2', 10)]);
    const store = createFsStore({ dir, today: () => '2026-12-17' });
    const ids = (await store.list('items')).map((d) => d.id).sort();
    assert.equal(ids.length, 20);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('two concurrent CAS writers on the same doc produce exactly one success and one CONFLICT (C11)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-cas-'));
  try {
    const a = createFsStore({ dir, today: () => '2026-12-17' });
    const b = createFsStore({ dir, today: () => '2026-12-17' });
    await a.put('briefs', { id: 'b1', rev: 'r0', text: 'init' });
    const results = await Promise.allSettled([
      a.put('briefs', { id: 'b1', rev: 'rA', text: 'from A' }, { ifUpdated: 'r0' }),
      b.put('briefs', { id: 'b1', rev: 'rB', text: 'from B' }, { ifUpdated: 'r0' }),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.code, 'CONFLICT');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
