// Judge questions for the summary and coach suites (T15): binary "Yes if …" items; the judge sees the facts the brief was
// written from, or the planner the coach saw plus the user's message — never note text (notes opt-in is off).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RUBRIC, buildJudgeMessages, judgeable, judgeTask } from '../../evals/judge.mjs';

const load = (suite, id) => JSON.parse(readFileSync(new URL(`../../evals/cases/${suite}/${id}.json`, import.meta.url), 'utf8'));

test('summary and coach are judged, each with an overall accept question', () => {
  assert.deepEqual(['summary', 'coach'].map(judgeable), [true, true]);
  assert.deepEqual(Object.keys(RUBRIC.summary), ['grounded', 'next', 'tone', 'accept']);
  assert.deepEqual(Object.keys(RUBRIC.coach), ['answers', 'grounded', 'fits', 'accept']);
});

test('summary judge task: the kind and the facts the brief was written from', () => {
  const c = load('summary', 'm01-behind-2h');
  const t = judgeTask(c);
  assert.deepEqual(Object.keys(t), ['kind', 'facts']);
  assert.equal(t.kind, 'morning');
  assert.ok(JSON.stringify(t.facts).includes('Finish the thesis'));
  const [sys, user] = buildJudgeMessages(c, { text: 'Hi.' });
  assert.match(sys.content, /grounded: Yes if[\s\S]*next: Yes if[\s\S]*tone: Yes if[\s\S]*accept: Yes if/);
  assert.deepEqual(JSON.parse(user.content).answer, { text: 'Hi.' });
});

test('coach judge task: the message and the planner the coach saw, without note text', () => {
  const c = load('coach', 'c01-progress');
  const t = judgeTask(c);
  assert.deepEqual(Object.keys(t), ['message', 'planner']);
  assert.equal(t.message, c.input.message);
  const notes = (c.input.data.notes ?? []).map((n) => n.text ?? n.body ?? '').filter(Boolean);
  assert.ok(notes.length, 'the coach data has a note to leave out');
  notes.forEach((n) => assert.ok(!JSON.stringify(t).includes(n), 'note text stays out of the judge prompt'));
});
