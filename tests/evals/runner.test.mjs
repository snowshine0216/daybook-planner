// Eval runner end to end (T10) on a replay: gold lock checked, eval.* traces written with cost, results.json and report.md,
// the spend cap stops new runs, and a replay run never writes calibration picks. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, cpSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname;
const USAGE = { prompt_tokens: 1000, completion_tokens: 200 };
const reply = (answer) => ({ choices: [{ message: { content: JSON.stringify(answer) } }], usage: USAGE });
const P = (key, milestoneKey, title, effortHours, deadline) => ({ key, milestoneKey, kind: 'skill', title, effortHours, deadline, minSession: 1, maxSession: 2, resources: [] });
const REPLAY = { entries: [
  { match: '- order: Yes if', body: reply({ answers: { order: 'yes', checkable: 'no', covers: 'yes', accept: 'no' }, reason: 'vague milestone' }) },
  { match: 'You grade one answer', body: reply({ answers: { spread: 'yes', urgent: 'yes', fit: 'yes', accept: 'yes' }, reason: 'fine' }) },
  { match: 'You turn a pasted roadmap', body: reply({ goals: [{ key: 'g1', title: 'Learn SQL', startDate: '2026-12-16', targetDate: '2027-01-31', weeklyBudgetHours: 4 }],
    milestones: [{ key: 'm1', goalKey: 'g1', month: '2026-12', title: 'Basics and joins', effortHours: 6 }, { key: 'm2', goalKey: 'g1', month: '2027-01', title: 'Window functions', effortHours: 10 }],
    pursuits: [P('p1', 'm1', 'SQL basics + joins', 6, '2026-12-31'), P('p2', 'm2', 'Window functions practice', 10, '2027-01-31')] }) },
  { match: 'My goals:', body: reply({ pursuits: [{ kind: 'book', title: 'A book', effortHours: 9, deadline: null, minSession: 1, maxSession: 2, resources: [] }] }) },
] };

// The plumbing tests allow grader-code changes (app work in progress must not break them); refusal is tested on a copy.
const runEval = (args, dir, root = ROOT, extra = ['--allow-grader-change']) => spawnSync(process.execPath, ['evals/runner.mjs', ...args, ...extra, '--out', join(dir, 'out')], { cwd: root, encoding: 'utf8',
  env: { ...process.env, DAYBOOK_LLM_REPLAY: join(dir, 'replay.json'), DAYBOOK_DATA_DIR: join(dir, 'data') } });

const setup = () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-eval-'));
  writeFileSync(join(dir, 'replay.json'), JSON.stringify(REPLAY));
  return dir;
};
const traces = (dir) => readdirSync(join(dir, 'data/traces')).flatMap((f) => readFileSync(join(dir, 'data/traces', f), 'utf8').split('\n').filter(Boolean).map(JSON.parse));

test('a replayed intake run writes eval traces with cost, results.json and report.md', () => {
  const dir = setup();
  const r = runEval(['--suite', 'intake', '--cases', 'i01-one-book', '--models', 'qwen,deepseek', '--repeats', '1'], dir);
  assert.equal(r.status, 0, r.stderr);
  const res = JSON.parse(readFileSync(join(dir, 'out/results.json'), 'utf8'));
  assert.deepEqual(res.rows.map((x) => [x.caseId, x.model, x.calls.length]), [['i01-one-book', 'qwen3.8-flash', 1], ['i01-one-book', 'deepseek-flash', 1]]);
  assert.ok(res.rows.every((x) => x.cost > 0 && x.tokens.input === 1000));
  assert.ok(traces(dir).every((t) => t.job === 'eval.intake.parse' && t.appVersion.startsWith('eval-replay:')));
  assert.equal(res.meta.replay, true);
  assert.match(readFileSync(join(dir, 'out/report.md'), 'utf8'), /\| intake \| deepseek-flash \| 1 \|/);
});

test('the spend cap stops new runs and the report says so', () => {
  const dir = setup();
  const r = runEval(['--suite', 'intake', '--models', 'qwen', '--repeats', '1', '--concurrency', '1', '--max-cny', '0.000001'], dir);
  assert.equal(r.status, 0, r.stderr);
  const res = JSON.parse(readFileSync(join(dir, 'out/results.json'), 'utf8'));
  assert.equal(res.rows.length, 1);
  assert.equal(res.meta.stopped, true);
  assert.match(readFileSync(join(dir, 'out/report.md'), 'utf8'), /Runs: 1 of 12 \(stopped at the ¥0\.000001 spend cap\)/);
});

test('bad options are refused before any call', () => {
  const dir = setup();
  const r = runEval(['--suite', 'nope'], dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /unknown suite nope/);
  assert.equal(existsSync(join(dir, 'data')), false);
});

test('a passing breakdown run is judged by the other model (eval.judge, its own traceId); a replay writes no calibration picks', () => {
  const dir = setup();
  const before = existsSync(join(ROOT, 'evals/calibration')) ? readdirSync(join(ROOT, 'evals/calibration')).length : 0;
  const r = runEval(['--suite', 'breakdown', '--cases', 'b01-one-goal', '--models', 'qwen', '--repeats', '1'], dir);
  assert.equal(r.status, 0, r.stderr);
  const res = JSON.parse(readFileSync(join(dir, 'out/results.json'), 'utf8'));
  assert.equal(res.rows[0].final, true, JSON.stringify(res.rows[0].problems));
  assert.deepEqual(res.judged.map((j) => [j.judge, j.ok, j.answers, j.traceId]), [['deepseek-flash', true, { order: true, checkable: false, covers: true, accept: false }, `${res.rows[0].traceId}_judge`]]);
  assert.match(readFileSync(join(dir, 'out/report.md'), 'utf8'), /\| qwen3\.8-flash \| deepseek-flash \| 1 \| 100% \| 0% \| 100% \| 0% \|/);
  const judgeTrace = traces(dir).find((t) => t.job === 'eval.judge');
  assert.equal(judgeTrace.model, 'deepseek-flash');
  assert.equal(existsSync(join(ROOT, 'evals/calibration')) ? readdirSync(join(ROOT, 'evals/calibration')).length : 0, before);
});

test('T10 grade S1: a run on grader code that changed since the lock is refused before any call, unless allowed and stated', () => {
  const dir = setup();
  const copy = join(dir, 'repo');
  ['evals', 'js', 'server', 'config'].forEach((d) => cpSync(join(ROOT, d), join(copy, d), { recursive: true }));
  writeFileSync(join(copy, 'package.json'), readFileSync(join(ROOT, 'package.json')));
  assert.equal(spawnSync(process.execPath, ['evals/make-cases.mjs', '--lock-only'], { cwd: copy }).status, 0, 'the copy starts from a fresh lock');
  appendFileSync(join(copy, 'js/lib/schedule.js'), '\n// changed\n');
  const args = ['--suite', 'intake', '--cases', 'i01-one-book', '--models', 'qwen', '--repeats', '1'];
  const refused = runEval(args, dir, copy, []);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /js\/lib\/schedule\.js \(grader code\) changed since the lock/);
  assert.equal(existsSync(join(dir, 'data')), false);
  const allowed = runEval(args, dir, copy);
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.match(readFileSync(join(dir, 'out/report.md'), 'utf8'), /grader code: CHANGED since the lock \(js\/lib\/schedule\.js\)/);
});
