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

// T10 grade S1: the graders' code (with the app modules they import) is locked too, so a validator change shows.
test('grader code: the import closure of evals/graders is listed, and a change to an imported app module is named', async () => {
  const { graderFiles, graderLockOf, graderProblems } = await import('../../evals/lib/lock.mjs');
  const files = graderFiles(ROOT).map((f) => f.replace(ROOT, ''));
  assert.ok(['evals/graders/schedule.mjs', 'js/lib/schedule.js', 'js/lib/roadmap.js', 'js/lib/intake.js'].every((f) => files.includes(f)), files.join(' '));
  const dir = mkdtempSync(join(tmpdir(), 'daybook-glock-'));
  cpSync(join(ROOT, 'evals'), join(dir, 'evals'), { recursive: true });
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  const lock = join(dir, 'lock.json');
  writeFileSync(lock, JSON.stringify({ files: {}, graders: graderLockOf(dir) }));
  assert.deepEqual(graderProblems(dir, lock), []);
  writeFileSync(join(dir, 'js/lib/schedule.js'), `${readFileSync(join(dir, 'js/lib/schedule.js'), 'utf8')}\n// changed\n`);
  assert.deepEqual(graderProblems(dir, lock), ['js/lib/schedule.js (grader code) changed since the lock']);
});
