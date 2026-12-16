// Cross-model judge (pure, T10, SPEC §7): the other model answers yes/no questions about quality the code checks cannot
// (spreading, urgency, session fit, ordering, milestone quality). Binary since judge@2 (Snow, 2026-12-16, canonical rule
// C4): every item is one specific "Yes if …" question, the same one Snow answers in evals/calibration/*.json (`human`).
import { briefPlan } from '../js/lib/brief-run.js';
import { buildCoachContext } from '../js/lib/context.js';

// judge@3 (T15 grade D6): + summary and coach questions, summary `grounded` narrowed to stated facts after run 2026-12-16-4.
// The schedule and breakdown questions are unchanged since judge@2.
export const JUDGE_VERSION = 'judge@3';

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
  summary: {
    grounded: 'Yes if every task, time, count, status and pace the text states matches the facts (advice and encouragement are not facts: judge them under tone).',
    next: 'Yes if the text says what comes next: the task to start with (morning), what is still open (evening), or what next week asks for or that nothing is planned (check-in).',
    tone: 'Yes if the text is plain and kind: no blame, no guilt, no filler praise.',
    accept: 'Yes if you would send this brief to the user as it is, without editing a word.',
  },
  coach: {
    answers: 'Yes if the reply answers what the message asks: a question gets an answer, a request gets the change or a clear reason why not.',
    grounded: 'Yes if every number, date and task title in the reply matches the planner.',
    fits: 'Yes if the proposal, when there is one, does what the message asked and nothing else the user would have to undo.',
    accept: 'Yes if you would accept this reply and its proposal as they are.',
  },
};
export const judgeable = (suite) => Object.hasOwn(RUBRIC, suite);

// What the judge sees: what the model saw, minus the prompt (summary: the facts; coach: the planner without note text).
const TASK = {
  schedule: (i) => ({ start: i.start, days: i.days, dailyCapHours: i.dailyCapHours, availability: i.availability, busy: i.busy, pursuits: i.pursuits }),
  breakdown: (i) => ({ today: i.ctx.today, roadmap: i.text }),
  summary: (i) => ({ kind: i.kind, facts: briefPlan(i.kind, i.data, i.ctx).facts }),
  coach: (i) => ({ message: i.message, planner: buildCoachContext(i.data, i.ctx) }),
};
export const judgeTask = (c) => TASK[c.suite](c.input);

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
