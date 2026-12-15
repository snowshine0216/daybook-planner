// Calibration picks (pure, T10): 6 judged answers for Snow to label — 3 schedule, 3 breakdown, alternating models and
// different cases, so the labels cover both judges. A file Snow already has is never replaced.
import { RUBRIC } from '../judge.mjs';

const interleave = (lists) => Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.map((l) => l[i])).flat().filter(Boolean);
const pickSuite = (judged, suite, n) => {
  const ok = judged.filter((j) => j.suite === suite && j.ok);
  const byModel = [...new Set(ok.map((j) => j.model))].map((m) => ok.filter((j) => j.model === m));
  return interleave(byModel).reduce((acc, j) => (acc.length >= n || acc.some((a) => a.caseId === j.caseId) ? acc : [...acc, j]), []);
};

export const calibrationPicks = (judged, have = []) => (have.length >= 6 ? []
  : [...pickSuite(judged, 'schedule', 3), ...pickSuite(judged, 'breakdown', 3)]);

export const calibrationFile = (j, task) => ({
  id: `${j.suite}-${j.caseId}-${j.model}`, suite: j.suite, caseId: j.caseId, model: j.model,
  howTo: 'Score each criterion 1-5 (5 excellent, 3 acceptable, 1 poor) into human.scores, without looking at judge.scores first.',
  rubric: RUBRIC[j.suite], task, answer: j.answer,
  judge: { model: j.judge, promptVersion: j.promptVersion, scores: j.scores, reason: j.reason },
  human: null,
});
