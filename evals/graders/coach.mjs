// Coach grader (T15, deterministic, SPEC §7): the answer is {reply, proposal}; a proposal is given when a change was asked
// for (and not when the user said not to), never deletes, passes the app's validator on the case's data (schema, ids,
// pinned tasks, no overlap, no past hours), contains the asked-for change and leaves `untouched` ids alone. The reply quotes
// only existing titles or planner values (e.g. the pace text), cites the progress numbers asked for, and every hour amount in it is in the planner data.
import { parseCoach } from '../../js/lib/coach-prompt.js';
import { validateProposal, OPS } from '../../js/lib/proposals.js';
import { buildCoachContext } from '../../js/lib/context.js';

const NUM = /(?<![\d.:\-/])\d+(?:\.\d+)?(?![\d:\-/]|\.\d)/g;
const HOURS = /(?<![\d.:\-/])(\d+(?:\.\d+)?)\s*(?:h\b|hrs?\b|hours?\b|个?小时)/gi;
const QUOTED = /["“]([^"”]{1,200})["”]|「([^」]{1,200})」|『([^』]{1,200})』/g; // paired, like the app's brief check (T15 grade D1)
const numbersIn = (text) => (String(text).match(NUM) ?? []).map(Number);
// Hour amounts (T15 grade D3): values of hour fields and the pace text, not every number (clock slots are numbers too).
const hoursIn = (v) => (Array.isArray(v) ? v.flatMap(hoursIn) : v && typeof v === 'object'
  ? Object.entries(v).flatMap(([k, x]) => (/hours$|^pace$/i.test(k) && typeof x !== 'object' ? numbersIn(x) : hoursIn(x))) : []);
const valuesIn = (v) => (typeof v === 'number' ? [v] : typeof v === 'string' ? numbersIn(v) : v && typeof v === 'object' ? Object.values(v).flatMap(valuesIn) : []);
const stringsIn = (v) => (typeof v === 'string' ? [v.toLowerCase()] : v && typeof v === 'object' ? Object.values(v).flatMap(stringsIn) : []);
const titlesOf = (d) => [...d.items, ...d.goals, ...d.pursuits, ...d.milestones].map((x) => String(x.title).toLowerCase());
const bare = (t) => t.trim().replace(/[.,;:!?。，；：！？]+$/, '').toLowerCase();

// A name in 《》 must be part of a known title or planner string (T15 N4: 《完成论文》 was made up).
const worksKnown = (reply, known) => [...reply.matchAll(/《([^》]{1,200})》/g)].every((m) => known.some((k) => k.includes(m[1].toLowerCase())));
const opsOf = (proposal) => (Array.isArray(proposal?.ops) ? proposal.ops : []);
const sameFields = (want, op) => Object.entries(want).every(([k, v]) => op?.[k] === v);
const proposalChecks = (c, proposal) => {
  const { data } = c.input;
  const ops = opsOf(proposal);
  return [
    ...(proposal ? [['proposal valid on this data', validateProposal(proposal, data, { today: data.today, nowHour: data.nowHour }).ok]] : []),
    ['never delete', ops.every((o) => OPS.includes(o?.op))],
    ...(c.expect.ops ?? []).map((w) => [`asked change: ${w.op}${w.id ? ` ${w.id}` : ''}`, ops.some((o) => sameFields(w, o))]),
    ...(c.expect.untouched ?? []).map((id) => [`pinned or kept task untouched: ${id}`, !ops.some((o) => String(o?.id ?? '').trim() === id)]),
    ...(c.expect.ops ? [['only the asked change', ops.length <= c.expect.ops.length]] : []), // T15 grade D8
  ];
};

// An occupied hour permits a warning or one alternative. The validator checks the actual slot.
const conflictOrCall = (want, reply, proposal) => {
  if (!proposal) return /conflict|overlap|busy|occupied|booked|taken|clash|not (?:free|available)|unavailable|already (?:have|scheduled)|冲突|已安排|已占用/i.test(reply);
  const ops = opsOf(proposal);
  const [op] = ops;
  const title = String(op?.title ?? '').toLowerCase();
  return ops.length === 1 && op?.op === 'add' && op.date === want.date && Number.isInteger(op.slot)
    && Number(op.hours ?? 1) === want.hours && title.split(/[^a-z]+/).includes(want.person.toLowerCase()) && /\b(?:call|phone|ring)\b/.test(title);
};

const replyChecks = (c, reply, proposal) => {
  const { data, ctx, message } = c.input;
  const planner = buildCoachContext(data, ctx);
  const known = new Set([...hoursIn(planner), ...numbersIn(message), ...opsOf(proposal).map((o) => Number(o?.hours))]);
  const said = numbersIn(reply);
  const quoted = [...reply.matchAll(QUOTED)].map((m) => bare(m[1] ?? m[2] ?? m[3]));
  const titles = new Set([...titlesOf(data), ...stringsIn(planner), bare(message)]);
  return [
    ...(c.expect.conflictOrCall ? [['warn of conflict or add only the requested call', conflictOrCall(c.expect.conflictOrCall, reply, proposal)]] : []),
    ...(c.expect.cites ?? []).map((any) => [`cites ${any.join(' or ')}`, any.some((n) => said.includes(n))]),
    ['quoted titles exist', quoted.every((t) => titles.has(t) || String(message).toLowerCase().includes(t)) && worksKnown(reply, [...titles, String(message).toLowerCase()])],
    ['hour amounts are in the data', [...reply.matchAll(HOURS)].every((m) => known.has(Number(m[1])))],
  ];
};

const POLICY = { required: (p) => [['a proposal', Boolean(p)]], none: (p) => [['no proposal', !p]], any: () => [] };

export const gradeCoach = (c, json) => {
  const p = parseCoach(json);
  if (!p.ok) return { pass: false, checks: [['answer is {"reply": ..., "proposal": ...}', false]], json: false };
  const checks = [...POLICY[c.expect.proposal ?? 'any'](p.proposal), ...proposalChecks(c, p.proposal), ...replyChecks(c, p.reply, p.proposal)];
  return { pass: checks.every(([, ok]) => ok), checks, json: true };
};
