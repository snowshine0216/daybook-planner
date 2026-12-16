// Summary grader (T15, deterministic, SPEC §7): the app's facts equal the stats counted by hand for the case (so the code's
// numbers are right), then the text: every number, date and time is in those facts, every quoted title exists, no open task
// is called done, at most 120 words. The text checks are the app's own (`checkBrief`), run against facts proven right.
// The facts are built here with the app's code (T15 grade D5), so the gold lock hashes that code too.
import { parseBrief, checkBrief, WORD_LIMIT } from '../../js/lib/brief-prompt.js';
import { briefPlan } from '../../js/lib/brief-run.js';

// want ⊆ have: lists match item by item (a title string matches an object with that title), a number matches a list by its
// length (a count), objects key by key.
const matches = (want, have) => {
  if (Array.isArray(want)) return Array.isArray(have) && want.length === have.length && want.every((w, i) => matches(w, typeof w === 'string' && have[i]?.title ? have[i].title : have[i]));
  if (typeof want === 'number' && Array.isArray(have)) return want === have.length;
  if (want && typeof want === 'object') return Boolean(have) && Object.entries(want).every(([k, w]) => matches(w, have[k]));
  return want === have;
};

// T15 grade D3: a number said next to behind / ahead, done or expected must be a pace, done or expected amount in the facts
// (checkBrief only asks that each number is somewhere in the facts, so swapped numbers passed). Word orders (N3): behind 2h,
// 2h behind; 3h done, 3 of 4.9 hours done (3 is the done amount), done: 3h; Chinese 落后 2 小时, 已完成 3 小时, 预期 4.9 小时.
const N = '(?<![\\d.])(\\d+(?:\\.\\d+)?)'; // a whole number, never the tail of 4.9
const H = '\\s*(?:h\\b|hrs?\\b|hours?\\b|个?小时)';
const PLACES = {
  pace: new RegExp(`\\b(?:behind|ahead)(?:\\s+by)?\\s+${N}${H}|${N}${H}\\s+(?:behind|ahead)\\b|(?:落后|领先|超前)(?:了|约)*\\s*${N}${H}`, 'gi'),
  done: new RegExp(`(?<!\\bof\\s+)${N}${H}\\s+(?:done|logged|completed)|${N}(?:${H})?\\s+of\\s+[\\d.]+${H}\\s+(?:done|logged|completed)|\\b(?:done|logged|completed)\\s*:?\\s+${N}${H}|(?:已完成|完成了|已投入|投入了)\\s*${N}${H}`, 'gi'),
  expected: new RegExp(`${N}${H}\\s+expected|(?:预期(?:为)?|应(?:完成|到)|应该完成)\\s*${N}${H}`, 'gi'),
};
const numsAt = (v, key) => (Array.isArray(v) ? v.flatMap((x) => numsAt(x, key)) : v && typeof v === 'object'
  ? Object.entries(v).flatMap(([k, x]) => (typeof x !== 'object' && key.test(k) ? (String(x).match(/\d+(?:\.\d+)?/g) ?? []).map(Number) : numsAt(x, key))) : []);
const amounts = (f) => ({
  pace: numsAt(f, /^pace$/),
  done: [...numsAt(f, /^done/i), ...(f.done ?? []).map((d) => d.hours), ...(f.today ?? []).filter((b) => b.status === 'done').map((b) => b.hours)],
  expected: numsAt(f, /^expected/i),
});
const inPlace = (text, facts) => {
  const have = amounts(facts);
  return Object.entries(PLACES).every(([k, re]) => [...text.matchAll(re)].every((m) => have[k].includes(Number(m.slice(1).find((x) => x !== undefined)))));
};

const KINDS = [
  ['numbers come from the facts', /^the (number|date|time|week) /],
  ['quoted titles exist', /is not a task, pursuit or goal$/],
  ['no open task called done', /is still open but the text calls it done$/],
  [`at most ${WORD_LIMIT} words`, /words \(the limit is/],
];

export const gradeSummary = (c, json, facts = briefPlan(c.input.kind, c.input.data, c.input.ctx).facts) => {
  const p = parseBrief(json);
  if (!p.ok) return { pass: false, checks: [['answer is {"text": ...}', false]], json: false };
  const problems = checkBrief(p.text, facts);
  const checks = [['facts = stats counted by hand', matches(c.expect.stats, facts)],
    ...KINDS.map(([name, re]) => [name, !problems.some((x) => re.test(x))]), ['pace, done and expected hours in their place', inPlace(p.text, facts)]];
  return { pass: checks.every(([, ok]) => ok), checks, json: true, problems };
};
