// Cross-model judge (pure, T10, SPEC §7): the other model answers yes/no questions about quality the code checks cannot
// (spreading, urgency, session fit, ordering, milestone quality). Binary since judge@2 (Snow, 2026-12-16, canonical rule
// C4): every item is one specific "Yes if …" question, the same one Snow answers in evals/calibration/*.json (`human`).
export const JUDGE_VERSION = 'judge@2';

export const RUBRIC = {
  schedule: {
    spread: 'Yes if no day holds two blocks of the same pursuit while another day in the window has free time and none of that pursuit.',
    urgent: 'Yes if no pursuit with a later deadline takes free time before a pursuit with an earlier deadline that still had hours to place.',
    fit: 'Yes if every block length suits its pursuit: practice and habits in short sessions (at most 1.5 h), deep work (project, course, book) in sessions of at least 1 h.',
    accept: 'Yes if you would accept this week as it is, without moving or resizing any block.',
  },
  breakdown: {
    order: 'Yes if nothing is planned before what it builds on (foundations and prerequisites come first).',
    checkable: 'Yes if every month has a milestone whose done-when you could tick off without judgement (a count, an artifact, a test taken).',
    covers: 'Yes if every line of the roadmap text shows up in some goal, milestone or pursuit.',
    accept: 'Yes if you would accept this breakdown as it is, without editing any row.',
  },
};
export const judgeable = (suite) => Object.hasOwn(RUBRIC, suite);

export const judgeTask = (c) => (c.suite === 'schedule'
  ? { start: c.input.start, days: c.input.days, dailyCapHours: c.input.dailyCapHours, availability: c.input.availability, busy: c.input.busy, pursuits: c.input.pursuits }
  : { today: c.input.ctx.today, roadmap: c.input.text });

export const buildJudgeMessages = (c, answer) => {
  const r = RUBRIC[c.suite];
  const lines = Object.entries(r).map(([k, v]) => `- ${k}: ${v}`).join('\n');
  const shape = Object.keys(r).map((k) => `"${k}": "yes" | "no"`).join(', ');
  return [
    { role: 'system', content: `You grade one answer of a planning assistant for quality. Hard rules (overlaps, caps, dates) are already checked by code: do not grade them. Answer each question yes or no; when in doubt, answer no:\n${lines}\nReturn only JSON: {"answers": {${shape}}, "reason": "one or two sentences naming what made any answer no"}` },
    { role: 'user', content: JSON.stringify({ task: judgeTask(c), answer }) },
  ];
};

// "yes"/"no" (any case) or true/false → boolean; anything else (numbers, "maybe") → null.
export const yesNo = (v) => {
  if (typeof v === 'boolean') return v;
  const s = String(v ?? '').trim().toLowerCase();
  return s === 'yes' ? true : s === 'no' ? false : null;
};

// → { ok, answers, reason }: ok only when every question has a yes or a no.
export const parseJudge = (suite, json) => {
  const answers = Object.fromEntries(Object.keys(RUBRIC[suite]).map((k) => [k, yesNo(json?.answers?.[k])]));
  return { ok: Object.values(answers).every((v) => v !== null), answers, reason: String(json?.reason ?? '').slice(0, 400) };
};

const mean = (xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);

// Share of yes per question for each suite × model (ok binary judgements only; judge@1 1-5 results have no answers).
export const judgeSummary = (judged) => {
  const bin = judged.filter((j) => j.ok && j.answers);
  return [...new Set(bin.map((j) => `${j.suite}\u0000${j.model}`))].sort().map((key) => {
    const [suite, model] = key.split('\u0000');
    const js = bin.filter((j) => j.suite === suite && j.model === model);
    return { suite, model, judge: js[0]?.judge ?? null, n: js.length,
      yes: Object.fromEntries(Object.keys(RUBRIC[suite]).map((k) => [k, mean(js.map((j) => (j.answers[k] ? 1 : 0)))])) };
  });
};

// Cohen's kappa for two yes/no raters; null when chance agreement is 1 (both always said the same single answer).
const kappa = (pairs) => {
  const po = mean(pairs.map(([j, h]) => (j === h ? 1 : 0)));
  const [pj, ph] = [mean(pairs.map(([j]) => (j ? 1 : 0))), mean(pairs.map(([, h]) => (h ? 1 : 0)))];
  const pe = pj * ph + (1 - pj) * (1 - ph);
  return pe === 1 ? null : (po - pe) / (1 - pe);
};

// Judge vs Snow on the labelled calibration cases: share equal, kappa, and each kind of disagreement.
export const agreement = (calibs) => {
  const labelled = calibs.filter((c) => c.human?.answers);
  const pairs = labelled.filter((c) => c.judge?.answers).flatMap((c) => Object.keys(c.judge.answers)
    .filter((k) => yesNo(c.human.answers[k]) !== null).map((k) => [c.judge.answers[k], yesNo(c.human.answers[k])]));
  const count = (j, h) => pairs.filter(([a, b]) => a === j && b === h).length;
  return { total: calibs.length, labelled: labelled.length, pairs: pairs.length,
    agree: pairs.length ? mean(pairs.map(([j, h]) => (j === h ? 1 : 0))) : null, kappa: pairs.length ? kappa(pairs) : null,
    judgeYesHumanNo: count(true, false), judgeNoHumanYes: count(false, true) };
};
