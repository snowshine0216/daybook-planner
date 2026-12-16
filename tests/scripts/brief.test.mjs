// npm run brief (T14): the CLI writes one brief per period into the data dir through the real gateway (replayed), and a second
// run for the same period does nothing unless --force.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname;
const REPLAY = join(ROOT, 'verification/journeys/replay/j7-brief.json');
const seed = (dir) => {
  const w = (name, rows) => writeFileSync(join(dir, `${name}.json`), JSON.stringify(rows));
  w('goals', [{ id: 'g', kind: 'outcome', title: 'Ship the thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6 }]);
  w('milestones', [{ id: 'm', goalId: 'g', month: '2026-12', effortHours: 20 }]);
  w('pursuits', [{ id: 'p', goalId: 'g', milestoneId: 'm', title: 'Write chapter 1', effortHours: 12, deadline: '2027-01-31', minSession: 1, maxSession: 2, prerequisites: [], status: 'active' }]);
  w('weekTargets', [{ weekKey: '2026-W51', pursuitId: 'p', hours: 3 }]);
  w('items', [{ id: 'a', title: 'Groceries', date: '2026-12-16', slot: 18, hours: 1, status: 'open', defers: [] }, { id: 'b', title: 'Draft intro', date: '2026-12-16', slot: 19, hours: 2, status: 'open', defers: [], pursuitId: 'p' },
    { id: 'c', title: 'Old report', date: '2026-12-10', slot: 10, hours: 1, status: 'open', defers: [] }]);
};
const run = (dir, ...args) => spawnSync(process.execPath, [join(ROOT, 'scripts/brief.mjs'), ...args],
  { cwd: ROOT, encoding: 'utf8', env: { ...process.env, TZ: 'Asia/Shanghai', DAYBOOK_DATA_DIR: dir, DAYBOOK_LLM_REPLAY: REPLAY } });

const morningCalls = (dir) => readdirSync(join(dir, 'traces')).flatMap((f) => readFileSync(join(dir, 'traces', f), 'utf8').split('\n').filter(Boolean))
  .map((l) => JSON.parse(l)).filter((r) => r.type === 'trace' && r.job === 'brief.morning');

test('--kind morning writes one ready brief and one traced call; a second run skips; --force writes it again', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-brief-'));
  try {
    seed(dir);
    const first = run(dir, '--kind', 'morning', '--at', '2026-12-16T07:30:00+08:00');
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /Morning brief for 2026-12-16/);
    assert.match(first.stdout, /Ship the thesis: behind 1h/);
    const briefs = JSON.parse(readFileSync(join(dir, 'briefs.json'), 'utf8'));
    assert.deepEqual(briefs.map((b) => [b.id, b.status, b.checks.ok]), [['morning:2026-12-16', 'ready', true]]);
    assert.equal(morningCalls(dir).length, 1);
    const again = run(dir, '--kind', 'morning', '--at', '2026-12-16T08:00:00+08:00');
    assert.equal(again.status, 0);
    assert.match(again.stdout, /already written/);
    assert.equal(morningCalls(dir).length, 1);
    assert.equal(run(dir, '--kind', 'morning', '--force', '--at', '2026-12-16T08:00:00+08:00').status, 0);
    assert.equal(morningCalls(dir).length, 2);
    assert.equal(JSON.parse(readFileSync(join(dir, 'briefs.json'), 'utf8')).length, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an unknown kind is a usage error', () => {
  const r = run(tmpdir(), '--kind', 'noon');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage: npm run brief -- --kind morning\|evening\|weekly/);
});

test('N1/N6: the CLI keeps the app rules (check-in only on Sundays, the Settings switches) unless --force', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-brief-'));
  try {
    seed(dir);
    const weekday = run(dir, '--kind', 'weekly', '--at', '2026-12-16T09:00:00+08:00');
    assert.equal(weekday.status, 0, weekday.stderr);
    assert.match(weekday.stdout, /runs on Sundays from 06:00.*--force/s);
    writeFileSync(join(dir, 'settings.json'), JSON.stringify([{ id: 'proactive', morning: false }]));
    assert.match(run(dir, '--kind', 'morning', '--at', '2026-12-16T07:30:00+08:00').stdout, /switched off in Settings/);
    assert.deepEqual(readdirSync(dir).filter((f) => f === 'briefs.json' || f === 'traces'), [], 'nothing written, nothing called');
    assert.equal(run(dir, '--kind', 'morning', '--force', '--at', '2026-12-16T07:30:00+08:00').status, 0);
    assert.equal(morningCalls(dir).length, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('D5: --force does not rewrite a check-in whose proposal was applied (its undo would be lost)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-brief-'));
  try {
    seed(dir);
    const applied = { id: 'weekly:2026-W51', kind: 'weekly', period: '2026-W51', status: 'ready', updatedAt: 'x', proposal: { status: 'applied', undo: [{ op: 'remove', id: 'i1' }] } };
    writeFileSync(join(dir, 'briefs.json'), JSON.stringify([applied]));
    const r = run(dir, '--kind', 'weekly', '--force', '--at', '2026-12-20T10:00:00+08:00');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /applied.*Undo it in the app first/s);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'briefs.json'), 'utf8')), [applied]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('D7: the CLI names an interrupted apply truthfully (finish it on the card), not "Undo it in the app first"', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-brief-'));
  try {
    seed(dir);
    writeFileSync(join(dir, 'briefs.json'), JSON.stringify([{ id: 'weekly:2026-W51', kind: 'weekly', period: '2026-W51', status: 'ready', updatedAt: 'x', proposal: { status: 'applying', undo: [] } }]));
    const r = run(dir, '--kind', 'weekly', '--force', '--at', '2026-12-20T10:00:00+08:00');
    assert.match(r.stdout, /Apply was interrupted.*Apply or Undo on its card/s);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Settings selects the brief model unless --model overrides it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-brief-'));
  try {
    seed(dir);
    writeFileSync(join(dir, 'settings.json'), JSON.stringify([{ id: 'models', brief: 'qwen-nothink' }]));
    const args = ['--kind', 'morning', '--at', '2026-12-16T07:30:00+08:00'];
    assert.match(run(dir, ...args).stdout, /qwen-nothink/);
    assert.match(run(dir, ...args, '--force', '--model', 'deepseek-flash').stdout, /deepseek-flash/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
