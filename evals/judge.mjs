// Cross-model judge (pure, T10, SPEC §7): the other model scores quality the code checks cannot (spacing, urgency,
// ordering, milestone quality), 1-5 per criterion. Secondary to the deterministic graders; calibrated against Snow's
// labels on 6 cases (evals/calibration/*.json, `human`).
export const JUDGE_VERSION = 'judge@1';

export const RUBRIC = {
  schedule: {
    spacing: 'work is spread over the days, not crammed into one day or into back-to-back long sessions',
    urgency: 'pursuits with earlier deadlines get their time earlier',
    fit: 'session lengths are sensible for each pursuit and suit the free windows',
  },
  breakdown: {
    ordering: 'foundations come before what builds on them, and prerequisites make sense',
    milestones: 'each month has a concrete milestone you could check as done',
    coverage: 'every item of the roadmap text shows up somewhere in the plan',
  },
};
export const judgeable = (suite) => Object.hasOwn(RUBRIC, suite);

export const judgeTask = (c) => (c.suite === 'schedule'
  ? { start: c.input.start, days: c.input.days, dailyCapHours: c.input.dailyCapHours, availability: c.input.availability, busy: c.input.busy, pursuits: c.input.pursuits }
  : { today: c.input.ctx.today, roadmap: c.input.text });

export const buildJudgeMessages = (c, answer) => {
  const r = RUBRIC[c.suite];
  const lines = Object.entries(r).map(([k, v]) => `- ${k}: ${v}`).join('\n');
  const shape = Object.keys(r).map((k) => `"${k}": 1-5`).join(', ');
  return [
    { role: 'system', content: `You grade one answer of a planning assistant for quality. Hard rules (overlaps, caps, dates) are already checked by code: do not grade them. Score each criterion 1-5 (5 excellent, 3 acceptable, 1 poor):\n${lines}\nReturn only JSON: {"scores": {${shape}}, "reason": "one or two sentences"}` },
    { role: 'user', content: JSON.stringify({ task: judgeTask(c), answer }) },
  ];
};

const score = (v) => (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 5 ? Number(v) : null);

// → { ok, scores, reason }: ok only when every criterion has a whole score 1-5.
export const parseJudge = (suite, json) => {
  const scores = Object.fromEntries(Object.keys(RUBRIC[suite]).map((k) => [k, score(json?.scores?.[k])]));
  return { ok: Object.values(scores).every((s) => s !== null), scores, reason: String(json?.reason ?? '').slice(0, 400) };
};

const mean = (xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);

// Mean score per criterion for each suite × model (judged runs only).
export const judgeSummary = (judged) => [...new Set(judged.map((j) => `${j.suite}\u0000${j.model}`))].sort().map((key) => {
  const [suite, model] = key.split('\u0000');
  const js = judged.filter((j) => j.suite === suite && j.model === model && j.ok);
  return { suite, model, judge: js[0]?.judge ?? null, n: js.length,
    means: Object.fromEntries(Object.keys(RUBRIC[suite]).map((k) => [k, mean(js.map((j) => j.scores[k]))])) };
});

// Judge vs Snow on the labelled calibration cases: share of criteria within 1 point, and exactly equal.
export const agreement = (calibs) => {
  const pairs = calibs.filter((c) => c.human?.scores && c.judge?.scores)
    .flatMap((c) => Object.keys(c.judge.scores).filter((k) => score(c.human.scores[k]) !== null).map((k) => [c.judge.scores[k], score(c.human.scores[k])]));
  return { total: calibs.length, labelled: calibs.filter((c) => c.human?.scores).length, pairs: pairs.length,
    within1: pairs.length ? mean(pairs.map(([j, h]) => (Math.abs(j - h) <= 1 ? 1 : 0))) : null,
    exact: pairs.length ? mean(pairs.map(([j, h]) => (j === h ? 1 : 0))) : null };
};
