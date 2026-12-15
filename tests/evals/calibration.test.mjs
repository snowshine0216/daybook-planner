// Calibration picks (T10): 3 schedule + 3 breakdown judged answers, different cases, models alternating; none once Snow has 6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calibrationPicks, calibrationFile } from '../../evals/lib/calibration.mjs';

const J = (suite, caseId, model, ok = true) => ({ suite, caseId, model, ok, judge: 'x', scores: {}, reason: '', answer: {} });

test('picks alternate models over different cases, only ok judgements, 3 per suite', () => {
  const judged = [J('schedule', 's1', 'q'), J('schedule', 's1', 'd'), J('schedule', 's2', 'q'), J('schedule', 's3', 'd'), J('schedule', 's4', 'q', false),
    J('breakdown', 'b1', 'q'), J('breakdown', 'b2', 'd')];
  assert.deepEqual(calibrationPicks(judged).map((j) => `${j.caseId}${j.model}`), ['s1q', 's3d', 's2q', 'b1q', 'b2d']);
  assert.deepEqual(calibrationPicks(judged, [1, 2, 3, 4, 5, 6]), []);
});

test('a calibration file carries the rubric, task, answer and judge scores, with human left for Snow', () => {
  const f = calibrationFile({ ...J('breakdown', 'b1', 'qwen3.8-flash'), scores: { ordering: 4 } }, { roadmap: 'r' });
  assert.equal(f.id, 'breakdown-b1-qwen3.8-flash');
  assert.deepEqual([f.human, f.judge.scores, f.task, Object.keys(f.rubric)], [null, { ordering: 4 }, { roadmap: 'r' }, ['ordering', 'milestones', 'coverage']]);
});

test('picks alternate models even when both models answered the same cases in the same order (live run order)', () => {
  const judged = ['s1', 's2', 's3', 's4'].flatMap((id) => [J('schedule', id, 'q'), J('schedule', id, 'd')]);
  assert.deepEqual(calibrationPicks(judged).map((j) => `${j.caseId}${j.model}`), ['s1q', 's2d', 's3q']);
});
