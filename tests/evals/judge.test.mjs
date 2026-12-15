// Cross-model judge (T10): prompt carries the task and the answer, scores are whole 1-5, summary and Snow agreement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildJudgeMessages, parseJudge, judgeSummary, agreement, judgeable } from '../../evals/judge.mjs';

const load = (suite, id) => JSON.parse(readFileSync(new URL(`../../evals/cases/${suite}/${id}.json`, import.meta.url), 'utf8'));

test('judge prompt: rubric criteria in the system message, task and answer as JSON; intake is not judged', () => {
  const c = load('breakdown', 'b01-one-goal');
  const [sys, user] = buildJudgeMessages(c, { goals: [] });
  assert.match(sys.content, /ordering[\s\S]*milestones[\s\S]*coverage/);
  assert.deepEqual(Object.keys(JSON.parse(user.content)), ['task', 'answer']);
  assert.equal(JSON.parse(user.content).task.roadmap, c.input.text);
  assert.deepEqual(['schedule', 'breakdown', 'intake'].map(judgeable), [true, true, false]);
});

test('judge answers: whole scores 1-5 only; a missing or out-of-range score makes it not ok', () => {
  assert.deepEqual(parseJudge('schedule', { scores: { spacing: 4, urgency: '5', fit: 3 }, reason: 'ok' }), { ok: true, scores: { spacing: 4, urgency: 5, fit: 3 }, reason: 'ok' });
  assert.equal(parseJudge('schedule', { scores: { spacing: 6, urgency: 5, fit: 3 } }).ok, false);
  assert.equal(parseJudge('schedule', { scores: { spacing: 4.5, urgency: 5, fit: 3 } }).ok, false);
  assert.equal(parseJudge('schedule', null).ok, false);
});

test('summary = mean per criterion over ok judgements; agreement counts labelled criteria within 1 point', () => {
  const j = (model, spacing, ok = true) => ({ suite: 'schedule', model, judge: 'deepseek-flash', ok, scores: { spacing, urgency: 4, fit: 3 } });
  const [s] = judgeSummary([j('qwen3.8-flash', 4), j('qwen3.8-flash', 2), j('qwen3.8-flash', 1, false)]);
  assert.deepEqual([s.n, s.means.spacing, s.means.urgency], [2, 3, 4]);
  const calibs = [{ judge: { scores: { a: 4, b: 2 } }, human: { scores: { a: 5, b: 5 } } }, { judge: { scores: { a: 3 } }, human: null }];
  assert.deepEqual(agreement(calibs), { total: 2, labelled: 1, pairs: 2, within1: 0.5, exact: 0 });
  assert.equal(agreement([{ judge: { scores: { a: 1 } }, human: null }]).within1, null);
});
