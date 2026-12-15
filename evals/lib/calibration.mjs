// Calibration picks (pure, T10): 6 judged answers for Snow to label — 3 schedule, 3 breakdown. The weakest judged
// answers come first (T10 grade S4: the labels must show whether the judge catches weak work), then models alternate
// over different cases. A file Snow already has is never replaced. Judge scores are kept apart from the label file.
import { RUBRIC } from '../judge.mjs';

const lowest = (j) => Math.min(...Object.values(j.scores ?? {}).filter(Number.isFinite));

// Greedy: each pick is a case not picked yet, from the other model than the last pick when there is one.
const pickSuite = (judged, suite, n) => {
  const ok = judged.filter((j) => j.suite === suite && j.ok).toSorted((a, b) => lowest(a) - lowest(b));
  return Array.from({ length: n }).reduce((acc) => {
    const free = ok.filter((j) => !acc.some((a) => a.caseId === j.caseId));
    const next = free.find((j) => j.model !== acc.at(-1)?.model) ?? free[0];
    return next ? [...acc, next] : acc;
  }, []);
};

export const calibrationPicks = (judged, have = []) => (have.length >= 6 ? []
  : [...pickSuite(judged, 'schedule', 3), ...pickSuite(judged, 'breakdown', 3)]);

// → { label } for evals/calibration/<id>.json (Snow fills human.scores) and { judge } for evals/calibration/judge/<id>.json.
export const calibrationFiles = (j, task) => {
  const id = `${j.suite}-${j.caseId}-${j.model}`;
  return {
    label: { id, suite: j.suite, caseId: j.caseId, model: j.model,
      howTo: 'Score each criterion 1-5 (5 excellent, 3 acceptable, 1 poor) into human.scores. The judge\'s scores are in judge/ on purpose: look after labelling.',
      rubric: RUBRIC[j.suite], task, answer: j.answer, human: null },
    judge: { id, model: j.judge, promptVersion: j.promptVersion, scores: j.scores, reason: j.reason },
  };
};

export const withJudge = (labels, judges) => labels.map((l) => ({ ...l, judge: judges.find((x) => x.id === l.id) ?? null }));
