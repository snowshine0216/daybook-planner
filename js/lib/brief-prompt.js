// Brief prompt (T14, pure): the LLM words the facts; code checks the words. Every number must be in the facts, every quoted
// title must exist, no open task may be called done, and the text stays short. One repair round names the problems.
export const BRIEF_VERSION = 'brief@1';
export const WORD_LIMIT = 120;

const WHAT = {
  morning: 'a morning brief: how each goal stands, what to start with today, and anything overdue',
  evening: 'an evening summary: what got done today, what is still open or was deferred and why, and how each goal stands',
  weekly: 'a Sunday check-in: how each goal went this week against its target, and what next week asks for (a plan the user can apply)',
};
const RULES = (kind) => `You write ${WHAT[kind]} for a personal planner, in the second person, warm and plain.
Use only the facts given as JSON. Every number you write must appear in the facts: do not add, subtract or round numbers, and do not invent percentages.
Put the exact title of any task, pursuit or goal you name in double quotes. Never call a task done unless its status is "done".
Write at most ${WORD_LIMIT} words of plain text: no headings, no Markdown.
Answer with only the JSON object {"text": "..."}.`;

export const buildBriefMessages = (kind, facts) => [
  { role: 'system', content: RULES(kind) },
  { role: 'user', content: `Facts for the ${kind} brief:\n${JSON.stringify(facts)}` },
];

export const parseBrief = (json) => {
  const text = typeof json?.text === 'string' ? json.text.trim() : '';
  return text ? { ok: true, text } : { ok: false, text: '' };
};

// Title quotes, each its own pair: straight / curly double quotes and the Chinese 「」 and 『』 (T15 grade D1). 《》 names a
// work (it may sit inside a title: "读《思考，快与慢》"), so it is not a quote.
const QL = '(?:["“][^"”]{1,200}["”]|「[^」]{1,200}」|『[^』]{1,200}』)';
const QUOTED = /["“]([^"”]{1,200})["”]|「([^」]{1,200})」|『([^』]{1,200})』/g;
const inner = (m) => m[1] ?? m[2] ?? m[3];
const DATE = /\b\d{4}-\d{2}-\d{2}\b/g;
const TIME = /\b\d{1,2}:\d{2}\b/g;
const WEEK = /\b\d{4}-W\d{2}\b/g;
const NUM = /\d+(?:\.\d+)?/g;
const stringsIn = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(stringsIn) : []);
const valuesIn = (v) => (typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(valuesIn) : []);
const tokens = (strings, re) => new Set(strings.flatMap((x) => x.match(re) ?? []));
const bare = (t) => t.trim().replace(/[.,;:!?。，；：！？]+$/, '');
const unquoted = (text) => text.replace(QUOTED, ' ');

// Quantities are the facts' numbers (and the pace text, e.g. "behind 2h"); digits inside dates, times, the week key or a
// quoted title are not quantities (T14 grade M2). A date or time in the text must be one the facts hold.
const numberProblems = (text, facts) => {
  const strings = stringsIn(facts);
  const known = { date: tokens(strings, DATE), time: tokens(strings, TIME), week: tokens(strings, WEEK) };
  const qty = new Set([...valuesIn(facts), ...(facts.goals ?? []).flatMap((g) => (String(g.pace).match(NUM) ?? []).map(Number))]);
  const t = unquoted(text);
  const bad = (kind, re) => (t.match(re) ?? []).filter((x) => !known[kind].has(x)).map((x) => `the ${kind} ${x} is not in your data`);
  const rest = t.replace(DATE, ' ').replace(TIME, ' ').replace(WEEK, ' ');
  return [...bad('date', DATE), ...bad('time', TIME), ...bad('week', WEEK),
    ...[...new Set((rest.match(NUM) ?? []).map(Number))].filter((n) => !qty.has(n)).map((n) => `the number ${n} is not in your data`)];
};

// Any string in the facts (titles, the pace, reasons) may be quoted; trailing punctuation inside the quotes is not part of it.
// A name in 《》 (a work) must be part of some string in the facts (T15 N4: 《完成论文》 was made up).
const WORK = /《([^》]{1,200})》/g;
const titleProblems = (text, facts) => {
  const strings = stringsIn(facts).map((t) => t.toLowerCase());
  const known = new Set(strings);
  const quoted = [...text.matchAll(QUOTED)].map((m) => bare(inner(m))).filter((t) => !known.has(t.toLowerCase()));
  const works = [...unquoted(text).matchAll(WORK)].map((m) => m[1]).filter((w) => !strings.some((s) => s.includes(w.toLowerCase())));
  return [...quoted, ...works].map((t) => `“${t}” is not a task, pursuit or goal`);
};

// A done claim (T14 re-grade D3, third grade D9) is (A) a past-tense verb followed by a list of titles — `you finished "A",
// "B", and "C"`, `Done today: "A"`, `got "A" done` — or (B) titles followed by is/are … done — `"A" and "B" are both done` —
// or (C) titles starting a sentence followed by done — `"A" — done.` Not claims: a negation just before the verb, a
// condition clause ending in a comma before the main clause (`Once "A" is done, start …`), `to be done: …`, and questions.
const LIST = `${QL}(?:\\s*(?:,\\s*(?:and\\s+)?|,?\\s+and\\s+|[、和与及])\\s*${QL})*`; // not ，: it ends a clause (T15 N1)
const VERBS = 'finished|completed|wrapped up|ticked off|checked off|crossed off|knocked out|got through|took care of|handled|closed out|done|did';
const VERB_FIRST = new RegExp(`\\b(?:${VERBS})(?:\\s+today)?\\s*:?\\s*(${LIST})`, 'gi');
const GOT_DONE = new RegExp(`\\b(?:got|had)\\s+(${LIST})\\s+done\\b`, 'gi');
const TITLES_FIRST = new RegExp(`(${LIST})\\s*,?\\s*(?:(?:which|that)\\s+)?(?:is|are|was|were|has been|have been)\\s+(?:(?:already|now|all|both)\\s+)*(?:done|finished|completed?)\\b`, 'gi');
const BARE = new RegExp(`(?:^|[.;!?:]\\s+)(${LIST})\\s*(?:[—–-]\\s*)?(?:(?:all|both)\\s+)?done\\b`, 'gi');
// Chinese (T15 grade D4, N1, R1, R2): a claim needs 已, 了 or the sentence ending on the verb — 已完成 X, 完成了 X,
// X 也做完了, X 已经完成, X 完成。 Not claims: plans (把 X 完成, 都完成 X), X 完成后, X 还没做完, conditions (等/如果 X 完成了，…).
const ZH_DONE = '(?:完成|做完|读完|写完|搞定|弄完)';
const ZH_VERB_FIRST = new RegExp(`(?:已经?${ZH_DONE}了?|${ZH_DONE}了)\\s*(${LIST})`, 'g');
const ZH_TITLES_FIRST = new RegExp(`(${LIST})\\s*(?=(?:(?:也|都|均|全部?)\\s*)*(?:已|${ZH_DONE}了))(?:(?:也|都|均|全部?|已经?)\\s*)*${ZH_DONE}`, 'g');
const ZH_TITLES_END = new RegExp(`(?<![把将]\\s*)(${LIST})\\s*(?:(?:也|都|均|全部?)\\s*)*${ZH_DONE}(?=\\s*(?:[。！!.]|$))`, 'g');
const ZH_CONDITION = /(?:等|如果|要是|假如|一旦|只要|待)[^。！？.!?]*$/;
const NEGATED = /(?:n't|\bnot|\bnever)\s+(?:\S+\s+){0,2}$/i;
const TO_BE = /\bto\s+(?:be\s+|get\s+)?$/i;
const CONDITION = /\b(?:once|after|when|whenever|if|until|before|unless)\b(?:\s+\S+){0,3}\s*$/i;
const NEXT_VERB = /^\s+(?:is|are|was|were|has|have|comes?|starts?|remains?|stays?|waits?|still)\b/i;
const titlesOf = (span) => [...span.matchAll(QUOTED)].map((m) => bare(inner(m)));

const notClaim = (before, rest, verbFirst) => (CONDITION.test(before) && /^[^.;!?]*,/.test(rest)) || ZH_CONDITION.test(before) || /[?？]/.test(rest.match(/[.!?。！？]/)?.[0] ?? '')
  || (verbFirst && (NEGATED.test(before) || TO_BE.test(before)));
const claims = (text, re, verbFirst) => [...text.matchAll(re)].flatMap((m) => {
  const start = m.index + m[0].indexOf(m[0].trimStart());
  const [before, rest] = [text.slice(Math.max(0, start - 40), start), text.slice(m.index + m[0].length)];
  if (notClaim(before, rest, verbFirst)) return [];
  const titles = titlesOf(m[1]);
  return verbFirst && titles.length > 1 && NEXT_VERB.test(rest) ? titles.slice(0, -1) : titles;
});
const openTitles = (f) => [...(f.today ?? []), ...(f.open ?? [])].filter((b) => b.status === 'open').map((b) => b.title)
  .concat(f.top ?? [], f.overdue?.titles ?? [], (f.deferred ?? []).map((d) => d.title));
// Titles named without quotes are quoted first, so `You finished Groceries` is a claim too (T15 grade D4).
const titlesIn = (v) => (Array.isArray(v) ? v.flatMap(titlesIn) : v && typeof v === 'object'
  ? [...(typeof v.title === 'string' ? [v.title] : []), ...Object.values(v).flatMap(titlesIn)] : []);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const quoteBare = (text, titles) => {
  if (!titles.length) return text;
  const alts = [...new Set(titles)].sort((a, b) => b.length - a.length).map(escape).join('|');
  return text.replace(new RegExp(`(${QL})|(?<![A-Za-z0-9])(${alts})(?![A-Za-z0-9])`, 'gi'), (m, q, t) => q ?? `"${t}"`);
};
const doneProblems = (text, facts) => {
  const open = new Set(openTitles(facts).map((t) => t.toLowerCase()));
  const quoted = quoteBare(text, [...titlesIn(facts), ...openTitles(facts)]);
  const outside = quoted.replace(QUOTED, (m) => m.replace(/[.,;:!?。，！？]+(?=.$)/u, '')); // “Groceries.” → “Groceries”
  const claimed = [...claims(outside, VERB_FIRST, true), ...claims(outside, GOT_DONE, false), ...claims(outside, TITLES_FIRST, false), ...claims(outside, BARE, false),
    ...claims(outside, ZH_VERB_FIRST, false), ...claims(outside, ZH_TITLES_FIRST, false), ...claims(outside, ZH_TITLES_END, false)].filter((t) => open.has(t.toLowerCase()));
  return [...new Set(claimed)].map((t) => `“${t}” is still open but the text calls it done`);
};

// Length in words; Chinese has no spaces, so two CJK characters count as one word (T15 grade D2).
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/g;
const wordsIn = (text) => text.replace(CJK, ' ').replace(/[\u3000-\u303f\uff00-\uffef]/g, ' ').split(/\s+/).filter(Boolean).length
  + Math.ceil((text.match(CJK) ?? []).length / 2);
export const checkBrief = (text, facts) => {
  const words = wordsIn(text);
  return [...numberProblems(text, facts), ...titleProblems(text, facts), ...doneProblems(text, facts), ...(words > WORD_LIMIT ? [`${words} words (the limit is ${WORD_LIMIT})`] : [])];
};

export const repairMessage = (problems) => ({ role: 'user',
  content: `Your brief broke these rules:\n${problems.map((p) => `- ${p}`).join('\n')}\nWrite it again from the same facts. Answer with only the JSON object {"text": "..."}.` });
