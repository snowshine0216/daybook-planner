// Calibration picks (T10): 3 schedule + 3 breakdown judged answers, different cases, models alternating; none once Snow has 6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calibrationPicks, calibrationFiles, withJudge } from '../../evals/lib/calibration.mjs';

const J = (suite, caseId, model, ok = true, answers = { a: true, b: true }) => ({ suite, caseId, model, ok, judge: 'x', answers, reason: '', answer: {} });

test('picks alternate models over different cases, only ok judgements, 3 per suite', () => {
  const judged = [J('schedule', 's1', 'q'), J('schedule', 's1', 'd'), J('schedule', 's2', 'q'), J('schedule', 's3', 'd'), J('schedule', 's4', 'q', false),
    J('breakdown', 'b1', 'q'), J('breakdown', 'b2', 'd')];
  assert.deepEqual(calibrationPicks(judged).map((j) => `${j.caseId}${j.model}`), ['s1q', 's3d', 's2q', 'b1q', 'b2d']);
  assert.deepEqual(calibrationPicks(judged, [1, 2, 3, 4, 5, 6]), []);
});

test('T10 grade S4: the label file has the yes/no questions, task and answer but no judge answers (they sit apart, so labels are not anchored)', () => {
  const { label, judge } = calibrationFiles({ ...J('breakdown', 'b1', 'qwen3.8-flash'), answers: { order: false } }, { roadmap: 'r' });
  assert.equal(label.id, 'breakdown-b1-qwen3.8-flash');
  assert.deepEqual([label.human, label.task, Object.keys(label.rubric), 'judge' in label], [null, { roadmap: 'r' }, ['order', 'checkable', 'covers', 'accept'], false]);
  assert.match(label.howTo, /true \(yes\) or false \(no\)/);
  assert.deepEqual(Object.keys(label.template), ['order', 'checkable', 'covers', 'accept'], 'a template to copy into human.answers');
  assert.deepEqual([judge.id, judge.answers, judge.promptVersion], [label.id, { order: false }, undefined]);
  assert.deepEqual(withJudge([label], [judge])[0].judge.answers, { order: false });
});

test('T10 grade S4: the weakest judged answers (most no) are picked first, so the labels can show whether the judge catches them', () => {
  const judged = [J('schedule', 's1', 'q'), J('schedule', 's2', 'd'), J('schedule', 's3', 'q'), J('schedule', 's4', 'd', true, { a: false, b: false }), J('schedule', 's5', 'q', true, { a: true, b: false })];
  assert.deepEqual(calibrationPicks(judged).map((j) => j.caseId), ['s4', 's5', 's2']);
});

test('picks alternate models even when both models answered the same cases in the same order (live run order)', () => {
  const judged = ['s1', 's2', 's3', 's4'].flatMap((id) => [J('schedule', id, 'q'), J('schedule', id, 'd')]);
  assert.deepEqual(calibrationPicks(judged).map((j) => `${j.caseId}${j.model}`), ['s1q', 's2d', 's3q']);
});
