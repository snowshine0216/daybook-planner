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

const NUM = /\d+(?:\.\d+)?/g;
const numbers = (s) => new Set((String(s).match(NUM) ?? []).map(Number));
const QUOTED = /["“]([^"”]{1,200})["”]/g;
// Every string in the facts (titles, the pace, reasons) may be quoted; trailing punctuation inside the quotes is not part of it.
const stringsIn = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(stringsIn) : []);
const bare = (t) => t.trim().replace(/[.,;:!?]+$/, '');
const openTitles = (facts) => [...(facts.today ?? []), ...(facts.open ?? [])].filter((b) => b.status === 'open').map((b) => b.title);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const numberProblems = (text, facts) => {
  const known = numbers(JSON.stringify(facts));
  return [...numbers(text)].filter((n) => !known.has(n)).map((n) => `the number ${n} is not in your data`);
};
const titleProblems = (text, facts) => {
  const known = new Set(stringsIn(facts).map((t) => t.toLowerCase()));
  return [...text.matchAll(QUOTED)].map((m) => bare(m[1])).filter((t) => !known.has(t.toLowerCase())).map((t) => `“${t}” is not a task, pursuit or goal`);
};
const doneProblems = (text, facts) => openTitles(facts)
  .filter((t) => new RegExp(`["“]${esc(t)}[.,;:!?]?["”][^.!?]{0,40}\\b(done|finished|completed)\\b`, 'i').test(text))
  .map((t) => `“${t}” is still open but the text calls it done`);

export const checkBrief = (text, facts) => {
  const words = text.split(/\s+/).filter(Boolean).length;
  return [...numberProblems(text, facts), ...titleProblems(text, facts), ...doneProblems(text, facts), ...(words > WORD_LIMIT ? [`${words} words (the limit is ${WORD_LIMIT})`] : [])];
};

export const repairMessage = (problems) => ({ role: 'user',
  content: `Your brief broke these rules:\n${problems.map((p) => `- ${p}`).join('\n')}\nWrite it again from the same facts. Answer with only the JSON object {"text": "..."}.` });
