// Eval runner parts (T10): run plan, job order, judge pairing, totals from trace records, the pool and its spend stop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planOf, jobsOf, judgeFor, SUITES } from '../../evals/lib/plan.mjs';
import { totalsOf, spentOf } from '../../evals/lib/totals.mjs';
import { runPool } from '../../evals/lib/pool.mjs';

test('plan: aliases resolve, all = every suite, defaults are 3 repeats, ¥15 cap, 4 at a time; unknown names are refused', () => {
  const p = planOf({ suite: 'all', models: 'qwen,deepseek,qwen-nothink' });
  assert.deepEqual([p.suites, p.models, p.repeats, p.maxCny, p.concurrency], [SUITES, ['qwen3.8-flash', 'deepseek-flash', 'qwen-nothink'], 3, 15, 4]);
  assert.deepEqual(SUITES, ['schedule', 'intake', 'breakdown', 'summary', 'coach']);
  assert.match(planOf({ suite: 'nope' }).error, /unknown suite nope/);
  assert.match(planOf({ models: 'gpt' }).error, /unknown model gpt/);
  assert.equal(planOf({ repeats: '1', 'max-cny': '0.5' }).maxCny, 0.5);
});

test('jobs go repeat by repeat, case by case, model by model, each with its own traceId', () => {
  const cases = [{ id: 'a', suite: 'schedule' }, { id: 'b', suite: 'intake' }, { id: 'c', suite: 'breakdown' }];
  const jobs = jobsOf(planOf({ suite: 'schedule,intake', models: 'qwen,deepseek', repeats: 2 }), cases, 'R');
  assert.deepEqual(jobs.map((j) => `${j.repeat}${j.c.id}${j.model[0]}`), ['0aq', '0ad', '0bq', '0bd', '1aq', '1ad', '1bq', '1bd']);
  assert.equal(jobs[0].traceId, 'ev_R_a_qwen3.8-flash_r1');
  assert.deepEqual(jobsOf(planOf({ cases: 'b', repeats: 1, models: 'qwen' }), cases, 'R').map((j) => j.c.id), ['b']);
});

test('the judge is the other model family', () => {
  assert.deepEqual(['qwen3.8-flash', 'qwen-nothink', 'deepseek-flash'].map(judgeFor), ['deepseek-flash', 'deepseek-flash', 'qwen3.8-flash']);
});

const T = (traceId, amount, input, output, ms) => ({ type: 'trace', traceId, cost: { amount }, usage: { input, output, reasoning: 0 }, timing: { totalMs: ms } });

test('totals sum every attempt of one run from its traces; an unpriced call makes the cost unknown, not 0', () => {
  const recs = [T('x', 0.01, 100, 20, 500), T('x', 0.02, 200, 30, 700), T('y', 1, 1, 1, 1), { type: 'span', traceId: 'x' }];
  const t = totalsOf(recs, 'x');
  assert.deepEqual([t.attempts, Math.round(t.cost * 1000), t.tokens.input, t.tokens.output, t.ms], [2, 30, 300, 50, 1200]);
  assert.equal(totalsOf([T('z', null, 1, 1, 1)], 'z').cost, null);
  assert.equal(spentOf([{ cost: 0.5 }, null, { cost: null }, { cost: 0.25 }]), 0.75);
});

test('the pool keeps job order, runs at most n at a time, and stops taking jobs once stop() is true (overshoot < n)', async () => {
  const live = { now: 0, max: 0, done: 0 };
  const worker = async (j) => {
    live.now += 1; live.max = Math.max(live.max, live.now);
    await new Promise((r) => setTimeout(r, 5));
    live.now -= 1; live.done += 1;
    return j * 10;
  };
  assert.deepEqual(await runPool([1, 2, 3, 4, 5], 2, worker), [10, 20, 30, 40, 50]);
  assert.equal(live.max, 2);
  live.done = 0;
  const out = await runPool([1, 2, 3, 4, 5, 6], 2, worker, () => live.done >= 2);
  assert.ok(live.done <= 3, 'at most n-1 jobs start after the stop line (they were already taken)');
  assert.equal(out.filter((x) => x === null).length, 6 - live.done);
});

test('the pool is a shared queue: a slow job does not hold back jobs that another worker can take', async () => {
  const order = [];
  const worker = async (j) => { await new Promise((r) => setTimeout(r, j.ms)); order.push(j.id); return j.id; };
  const jobs = [{ id: 'slowA', ms: 60 }, { id: 'fast1', ms: 5 }, { id: 'fast2', ms: 5 }, { id: 'fast3', ms: 5 }];
  assert.deepEqual(await runPool(jobs, 2, worker), ['slowA', 'fast1', 'fast2', 'fast3']);
  assert.deepEqual(order, ['fast1', 'fast2', 'fast3', 'slowA'], 'round-robin lanes would put fast2 behind slowA');
});

test('T10 grade S2: an attempt that timed out has no usage, so the run cost is unknown, not ¥0; bands are kept', () => {
  const t = { ...T('x', 0, 0, 0, 60000), status: 'timeout' };
  assert.equal(totalsOf([t], 'x').cost, null);
  assert.deepEqual(totalsOf([{ ...T('y', 0.01, 1, 1, 1), status: 'ok', cost: { amount: 0.01, band: 'offpeak' } }], 'y').bands, ['offpeak']);
});
