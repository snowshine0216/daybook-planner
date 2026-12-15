// Calibration picks (pure, T10): 6 judged answers for Snow to label — 3 schedule, 3 breakdown, alternating models and
// different cases, so the labels cover both judges. A file Snow already has is never replaced.
import { RUBRIC } from '../judge.mjs';

// Greedy: each pick is a case not picked yet, from the other model than the last pick when there is one.
const pickSuite = (judged, suite, n) => {
  const ok = judged.filter((j) => j.suite === suite && j.ok);
  return Array.from({ length: n }).reduce((acc) => {
    const free = ok.filter((j) => !acc.some((a) => a.caseId === j.caseId));
    const next = free.find((j) => j.model !== acc.at(-1)?.model) ?? free[0];
    return next ? [...acc, next] : acc;
  }, []);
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
