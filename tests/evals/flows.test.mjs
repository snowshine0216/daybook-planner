// Eval flows (T10) with a scripted fake gateway: the same pipeline as the app, jobs named eval.*, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runCase } from '../../evals/flows.mjs';
import { greedySchedule } from '../../js/lib/greedy.js';

const load = (suite, id) => JSON.parse(readFileSync(new URL(`../../evals/cases/${suite}/${id}.json`, import.meta.url), 'utf8'));
// Answers in order; each call is recorded with its job so a test can name what was asked.
const fake = (answers) => {
  const jobs = [];
  const call = async (body) => {
    jobs.push(body.job);
    const a = answers[jobs.length - 1];
    return a === undefined ? { ok: false, status: 'error', id: `t${jobs.length}`, ms: 1 } : { ok: true, status: 'ok', id: `t${jobs.length}`, json: a, ms: 2 };
  };
  return { call, jobs };
};

test('schedule: a valid first answer passes raw and final with one eval.schedule.propose call', async () => {
  const c = load('schedule', 's10-busy-evenings');
  const f = fake([greedySchedule(c.input)]);
  const row = await runCase(c, 'qwen', f.call, 'tr1');
  assert.deepEqual(f.jobs, ['eval.schedule.propose']);
  assert.equal(row.raw, true);
  assert.equal(row.final, true);
  assert.equal(row.source, 'llm');
  assert.equal(row.calls.length, 1);
});

test('schedule: a broken answer, a broken repair, then the rule-based fallback counts as a fail', async () => {
  const c = load('schedule', 's10-busy-evenings');
  const bad = { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 3, hours: 1 }], unscheduled: [] };
  const f = fake([bad, bad]);
  const row = await runCase(c, 'qwen', f.call, 'tr2');
  assert.deepEqual(f.jobs, ['eval.schedule.propose', 'eval.schedule.repair']);
  assert.equal(row.raw, false);
  assert.equal(row.fallback, true);
  assert.equal(row.final, false);
  assert.ok(row.problems.length > 0);
});

const INTAKE_GOOD = { pursuits: [
  { kind: 'video', title: 'Watch the GPT video', effortHours: 2, deadline: '2026-12-25', minSession: 1, maxSession: 2, resources: ['https://www.youtube.com/watch?v=kCc8FmEb1nY'], prerequisites: [] },
  { kind: 'book', title: 'Read DDIA chapter 1', effortHours: 3, deadline: '2026-12-25', minSession: 1, maxSession: 2, resources: ['https://dataintensive.net/'], prerequisites: [] }] };

test('intake: one eval.intake.parse call graded; a failed call is a fail naming the check', async () => {
  const c = load('intake', 'i03-links');
  const ok = fake([INTAKE_GOOD]);
  assert.equal((await runCase(c, 'deepseek', ok.call, 'tr3')).final, true);
  assert.deepEqual(ok.jobs, ['eval.intake.parse']);
  const row = await runCase(c, 'deepseek', fake([]).call, 'tr4');
  assert.equal(row.final, false);
  assert.ok(row.problems.length > 0);
});

const P = (key, milestoneKey, title, effortHours, deadline) => ({ key, milestoneKey, kind: 'skill', title, effortHours, deadline, minSession: 1, maxSession: 2, resources: [] });
const SQL = { goals: [{ key: 'g1', title: 'Learn SQL', startDate: '2026-12-16', targetDate: '2027-01-31', weeklyBudgetHours: 4 }],
  milestones: [{ key: 'm1', goalKey: 'g1', month: '2026-12', title: 'Basics and joins', effortHours: 6 }, { key: 'm2', goalKey: 'g1', month: '2027-01', title: 'Window functions', effortHours: 10 }],
  pursuits: [P('p1', 'm1', 'SQL basics + joins', 6, '2026-12-31'), P('p2', 'm2', 'Window functions practice', 10, '2027-01-31')] };
const LATE = { ...SQL, pursuits: [{ ...SQL.pursuits[0], deadline: '2026-11-30' }, SQL.pursuits[1]] };

test('breakdown: a good first answer passes with one call', async () => {
  const f = fake([SQL]);
  const row = await runCase(load('breakdown', 'b01-one-goal'), 'qwen', f.call, 'tr5');
  assert.deepEqual(f.jobs, ['eval.roadmap.breakdown']);
  assert.equal(row.final, true);
});

test('breakdown: a fixable answer is repaired; a repair that moves the target is rejected and the first answer is graded', async () => {
  const c = load('breakdown', 'b01-one-goal');
  const fixed = await runCase(c, 'qwen', fake([LATE, SQL]).call, 'tr6');
  assert.equal(fixed.raw, false);
  assert.equal(fixed.source, 'repaired');
  assert.equal(fixed.final, true);
  const moved = { ...SQL, goals: [{ ...SQL.goals[0], targetDate: '2027-02-28' }] };
  const f = fake([LATE, moved]);
  const rejected = await runCase(c, 'qwen', f.call, 'tr7');
  assert.deepEqual(f.jobs, ['eval.roadmap.breakdown', 'eval.roadmap.repair']);
  assert.equal(rejected.source, 'repair_rejected');
  assert.equal(rejected.final, false);
  assert.ok(rejected.changes.some((t) => /target/.test(t)));
});
