// Gold lock (T10): the committed cases match evals/gold.lock, and any edit to a case is named.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lockProblems } from '../../evals/lib/lock.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;

test('the committed eval cases match the gold lock', () => {
  assert.deepEqual(lockProblems(ROOT, join(ROOT, 'evals/cases'), join(ROOT, 'evals/gold.lock')), []);
});

test('an edited case is named as changed since the lock', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-lock-'));
  cpSync(join(ROOT, 'evals'), join(dir, 'evals'), { recursive: true });
  const f = join(dir, 'evals/cases/intake/i01-one-book.json');
  writeFileSync(f, readFileSync(f, 'utf8').replace('"effortHours": 9', '"effortHours": 8'));
  assert.deepEqual(lockProblems(dir, join(dir, 'evals/cases'), join(dir, 'evals/gold.lock')), ['evals/cases/intake/i01-one-book.json changed since the lock']);
});

test('cases promoted from traces (gitignored, personal) are not gold and never break the lock', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-lock-'));
  cpSync(join(ROOT, 'evals'), join(dir, 'evals'), { recursive: true });
  mkdirSync(join(dir, 'evals/cases/from-traces'), { recursive: true });
  writeFileSync(join(dir, 'evals/cases/from-traces/x.json'), '{}');
  assert.deepEqual(lockProblems(dir, join(dir, 'evals/cases'), join(dir, 'evals/gold.lock')), []);
});
