// Cross-model judge (T10; binary since judge@2, Snow 2026-12-16): yes/no questions, summary as yes-rates, agreement with Snow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RUBRIC, buildJudgeMessages, parseJudge, judgeSummary, agreement, judgeable } from '../../evals/judge.mjs';

const load = (suite, id) => JSON.parse(readFileSync(new URL(`../../evals/cases/${suite}/${id}.json`, import.meta.url), 'utf8'));
const S = (spread, urgent = true, fit = true, accept = true) => ({ spread, urgent, fit, accept });

test('canonical rule C4: every rubric item is one specific yes/no question ("Yes if …"), no scales', () => {
  Object.values(RUBRIC).flatMap(Object.values).forEach((q) => {
    assert.match(q, /^Yes if /, q);
    assert.doesNotMatch(q, /\b1-5\b|\b1–5\b|scale|score/i, q);
  });
  assert.ok(Object.values(RUBRIC).every((r) => 'accept' in r), 'each suite asks the overall "would you accept it as is"');
});

test('judge prompt: the questions in the system message, yes/no JSON shape, task and answer as JSON; intake is not judged', () => {
  const c = load('breakdown', 'b01-one-goal');
  const [sys, user] = buildJudgeMessages(c, { goals: [] });
  assert.match(sys.content, /order: Yes if[\s\S]*checkable: Yes if[\s\S]*covers: Yes if[\s\S]*accept: Yes if/);
  assert.match(sys.content, /"order": "yes" \| "no"/);
  assert.doesNotMatch(sys.content, /1-5/);
  assert.deepEqual(Object.keys(JSON.parse(user.content)), ['task', 'answer']);
  assert.equal(JSON.parse(user.content).task.roadmap, c.input.text);
  assert.deepEqual(['schedule', 'breakdown', 'intake'].map(judgeable), [true, true, false]);
});

test('judge answers: yes/no (or true/false) only; a missing, numeric or other answer makes it not ok', () => {
  assert.deepEqual(parseJudge('schedule', { answers: { spread: 'yes', urgent: 'No', fit: true, accept: false }, reason: 'ok' }),
    { ok: true, answers: S(true, false, true, false), reason: 'ok' });
  assert.equal(parseJudge('schedule', { answers: { spread: 4, urgent: 'yes', fit: 'yes', accept: 'yes' } }).ok, false);
  assert.equal(parseJudge('schedule', { answers: { spread: 'maybe', urgent: 'yes', fit: 'yes', accept: 'yes' } }).ok, false);
  assert.equal(parseJudge('schedule', { answers: { spread: 'yes' } }).ok, false);
  assert.equal(parseJudge('schedule', null).ok, false);
});

test('summary = share of yes per question over ok binary judgements; judge@1 (1-5) results are left out', () => {
  const j = (model, spread, ok = true) => ({ suite: 'schedule', model, judge: 'deepseek-flash', ok, answers: S(spread) });
  const old = { suite: 'schedule', model: 'qwen3.8-flash', judge: 'deepseek-flash', ok: true, scores: { spacing: 4 } };
  const [s] = judgeSummary([j('qwen3.8-flash', true), j('qwen3.8-flash', false), j('qwen3.8-flash', false, false), old]);
  assert.deepEqual([s.n, s.yes.spread, s.yes.urgent], [2, 0.5, 1]);
});

test('agreement: share of answers equal, Cohen kappa, and how often the judge said yes where Snow said no', () => {
  const c = (judge, human) => ({ judge: { answers: judge }, human: human && { answers: human } });
  const calibs = [
    c({ a: true, b: true, x: true }, { a: true, b: false }),
    c({ a: false, b: false }, { a: false, b: false }),
    c({ a: true }, null),
  ];
  const a = agreement(calibs);
  assert.deepEqual([a.total, a.labelled, a.pairs, a.agree, a.judgeYesHumanNo, a.judgeNoHumanYes], [3, 2, 4, 0.75, 1, 0]);
  assert.equal(Math.round(a.kappa * 100) / 100, 0.5);
  assert.equal(agreement([c({ a: true }, null)]).agree, null);
  assert.equal(agreement([c({ a: true }, { a: 'yes' })]).agree, 1, 'Snow may type "yes"/"no" too');
});
