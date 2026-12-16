// Summary grader (T15, deterministic, SPEC §7): the app's facts equal the stats counted by hand for the case (so the code's
// numbers are right), then the text: every number, date and time is in those facts, every quoted title exists, no open task
// is called done, at most 120 words. The text checks are the app's own (`checkBrief`), run against facts proven right.
import { parseBrief, checkBrief, WORD_LIMIT } from '../../js/lib/brief-prompt.js';

// want ⊆ have: lists match item by item (a title string matches an object with that title), a number matches a list by its
// length (a count), objects key by key.
const matches = (want, have) => {
  if (Array.isArray(want)) return Array.isArray(have) && want.length === have.length && want.every((w, i) => matches(w, typeof w === 'string' && have[i]?.title ? have[i].title : have[i]));
  if (typeof want === 'number' && Array.isArray(have)) return want === have.length;
  if (want && typeof want === 'object') return Boolean(have) && Object.entries(want).every(([k, w]) => matches(w, have[k]));
  return want === have;
};

const KINDS = [
  ['numbers come from the facts', /^the (number|date|time|week) /],
  ['quoted titles exist', /is not a task, pursuit or goal$/],
  ['no open task called done', /is still open but the text calls it done$/],
  [`at most ${WORD_LIMIT} words`, /words \(the limit is/],
];

export const gradeSummary = (c, json, facts) => {
  const p = parseBrief(json);
  if (!p.ok) return { pass: false, checks: [['answer is {"text": ...}', false]], json: false };
  const problems = checkBrief(p.text, facts);
  const checks = [['facts = stats counted by hand', matches(c.expect.stats, facts)],
    ...KINDS.map(([name, re]) => [name, !problems.some((x) => re.test(x))])];
  return { pass: checks.every(([, ok]) => ok), checks, json: true, problems };
};
