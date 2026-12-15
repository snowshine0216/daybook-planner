// Integration: the JSONL trace store on a temp dir (updates and spans).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTraceStore } from '../../server/traces.mjs';

const tempDir = () => mkdtempSync(join(tmpdir(), 'daybook-traces-'));
const trace = (id, ts) => ({ type: 'trace', id, traceId: `pl_${id}`, ts, outcome: null, labels: [] });

test('updates for unknown traces are refused; updates are filed with their trace (T2 grade S4)', async () => {
  const dir = tempDir();
  const store = createTraceStore({ dir, now: () => '2027-01-05T02:00:00.000Z' });
  await store.append(trace('tr_a', '2026-12-16T02:30:00.000Z'));
  assert.equal(await store.update('tr_missing', 'labels', ['x']), false);
  assert.equal(await store.update('tr_a', 'labels', ['late']), true);
  const [t] = await store.list({ from: '2026-12-16', to: '2026-12-16' });
  assert.deepEqual(t.labels, ['late']);
  assert.deepEqual(readdirSync(join(dir, 'traces')), ['2026-12-16.jsonl']);
});

test('deterministic spans (validate, fallback, user review) are stored per pipeline (T2 grade S5)', async () => {
  const store = createTraceStore({ dir: tempDir() });
  await store.span({ traceId: 'pl_x', name: 'validate', kind: 'det', totalMs: 3, result: { violations: 1 }, at: '2026-12-16T02:30:01.000Z' });
  await store.span({ traceId: 'pl_y', name: 'validate', kind: 'det', totalMs: 1, result: {}, at: '2026-12-16T02:30:01.000Z' });
  assert.deepEqual((await store.spans('pl_x')).map((s) => [s.name, s.kind, s.totalMs]), [['validate', 'det', 3]]);
  assert.deepEqual(await store.list(), []);
});

test('span records use server-owned type, spanId and ts; callers cannot forge a trace (T2 grade N13, N14)', async () => {
  const store = createTraceStore({ dir: tempDir(), now: () => '2026-12-16T02:30:00.000Z' });
  await store.span({ type: 'trace', id: 'tr_fake', spanId: 'mine', traceId: 'pl_x', parentId: 'tr_1', name: 'validate', kind: 'det', totalMs: 2, result: { ok: true } });
  assert.deepEqual(await store.list(), []);
  const [s] = await store.spans('pl_x');
  assert.equal(s.type, 'span');
  assert.match(s.spanId, /^sp_/);
  assert.equal(s.id, undefined);
  assert.deepEqual([s.parentId, s.name, s.ts], ['tr_1', 'validate', '2026-12-16T02:30:00.000Z']);
});
