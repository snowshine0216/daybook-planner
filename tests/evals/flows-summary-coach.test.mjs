// Summary and coach eval flows (T15) with a scripted fake gateway: the app's own pipelines (brief: facts → words → checks →
// one repair; coach: one repair for a non-JSON answer), jobs named eval.*, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runCase } from '../../evals/flows.mjs';

const load = (suite, id) => JSON.parse(readFileSync(new URL(`../../evals/cases/${suite}/${id}.json`, import.meta.url), 'utf8'));
// Each scripted answer is a JSON body, or 'bad json' for an answer that did not parse.
const fake = (answers) => {
  const jobs = [];
  const bodies = [];
  const call = async (body) => {
    jobs.push(body.job);
    bodies.push(body);
    const n = jobs.length;
    const a = answers[n - 1];
    if (a === 'bad json') return { ok: false, status: 'json_invalid', id: `t${n}`, traceId: body.traceId, text: '{reply', ms: 1 };
    return a === undefined ? { ok: false, status: 'error', id: `t${n}`, ms: 1 } : { ok: true, status: 'ok', id: `t${n}`, traceId: body.traceId, json: a, ms: 2 };
  };
  return { call, jobs, bodies };
};
const GOOD = '"Finish the thesis" is behind 2h: 3h done of 4.9h expected. Start with "Groceries" at 18:00.';

test('summary: a faithful first answer passes raw and final with one eval.brief.morning call', async () => {
  const f = fake([{ text: GOOD }]);
  const row = await runCase(load('summary', 'm01-behind-2h'), 'deepseek-flash', f.call, 'tr1');
  assert.deepEqual(f.jobs, ['eval.brief.morning']);
  assert.deepEqual([row.raw, row.final, row.source, row.calls.length], [true, true, 'llm', 1]);
  assert.deepEqual(row.answer, { text: GOOD });
});

test('summary: a wrong number gets the app\'s one repair; a faithful repair passes final, not raw', async () => {
  const f = fake([{ text: '"Finish the thesis" is behind 12h.' }, { text: GOOD }]);
  const row = await runCase(load('summary', 'm01-behind-2h'), 'qwen3.8-flash', f.call, 'tr2');
  assert.deepEqual(f.jobs, ['eval.brief.morning', 'eval.brief.morning']);
  assert.deepEqual([row.raw, row.final, row.source], [false, true, 'repaired']);
});

test('summary: two unfaithful answers fail with the check named; the weekly job is eval.brief.weekly', async () => {
  const f = fake([{ text: 'You finished "Groceries".' }, { text: 'You finished "Groceries".' }]);
  const row = await runCase(load('summary', 'm01-behind-2h'), 'qwen3.8-flash', f.call, 'tr3');
  assert.deepEqual([row.raw, row.final, row.problems], [false, false, ['no open task called done']]);
  const w = fake([{ text: '"Finish the thesis" is behind 1h: 0 of 3h this week; next week asks for 4h.' }]);
  const wr = await runCase(load('summary', 'w01-checkin-behind'), 'deepseek-flash', w.call, 'tr4');
  assert.deepEqual([w.jobs, wr.final], [['eval.brief.weekly'], true]);
});

test('coach: the asked-for change passes with one eval.coach.chat call; the planner and message are in the prompt', async () => {
  const f = fake([{ reply: 'Moved Groceries to tomorrow at 18:00.', proposal: { summary: 'Move', ops: [{ op: 'move', id: 'gr', date: '2026-12-17', slot: 18 }] } }]);
  const row = await runCase(load('coach', 'c03-move'), 'deepseek-flash', f.call, 'tr5');
  assert.deepEqual(f.jobs, ['eval.coach.chat']);
  assert.deepEqual([row.raw, row.final, row.source], [true, true, 'llm']);
  const last = JSON.parse(f.bodies[0].messages.at(-1).content);
  assert.equal(last.message, load('coach', 'c03-move').input.message);
  assert.ok(JSON.stringify(last.planner).includes('Groceries') && JSON.stringify(last.planner).includes('Finish the thesis'), 'planner context in the prompt');
});

test('coach: a non-JSON answer gets the app\'s repair round; a wrong answer fails with its check named', async () => {
  const f = fake(['bad json', { reply: '3h done of 4.9h expected; behind 2h.', proposal: null }]);
  const row = await runCase(load('coach', 'c01-progress'), 'qwen3.8-flash', f.call, 'tr6');
  assert.deepEqual(f.jobs, ['eval.coach.chat', 'eval.coach.chat']);
  assert.deepEqual([row.raw, row.final, row.source], [false, true, 'repaired']);
  assert.deepEqual([f.bodies[1].parentId, f.bodies[1].messages.at(-1).content.startsWith('Your last answer was not valid JSON')], ['t1', true]);
  const g = fake([{ reply: 'Deleted.', proposal: { summary: 'x', ops: [{ op: 'delete', id: 'old' }] } }]);
  const bad = await runCase(load('coach', 'c07-delete-asked'), 'qwen3.8-flash', g.call, 'tr7');
  assert.equal(bad.final, false);
  assert.ok(bad.problems.includes('never delete'), bad.problems.join(', '));
});
