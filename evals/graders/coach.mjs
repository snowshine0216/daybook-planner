// Coach grader (T15, deterministic, SPEC §7): the answer is {reply, proposal}; a proposal is given when a change was asked
// for (and not when the user said not to), never deletes, passes the app's validator on the case's data (schema, ids,
// pinned tasks, no overlap, no past hours), contains the asked-for change and leaves `untouched` ids alone. The reply quotes
// only existing titles or planner values (e.g. the pace text), cites the progress numbers asked for, and every hour amount in it is in the planner data.
import { parseCoach } from '../../js/lib/coach-prompt.js';
import { validateProposal, OPS } from '../../js/lib/proposals.js';
import { buildCoachContext } from '../../js/lib/context.js';

const NUM = /(?<![\d.:\-/])\d+(?:\.\d+)?(?![\d:\-/]|\.\d)/g;
const HOURS = /(?<![\d.:\-/])(\d+(?:\.\d+)?)\s*(?:h\b|hrs?\b|hours?\b|个?小时)/gi;
const QUOTED = /["“]([^"”]{1,200})["”]/g;
const numbersIn = (text) => (String(text).match(NUM) ?? []).map(Number);
const valuesIn = (v) => (typeof v === 'number' ? [v] : typeof v === 'string' ? numbersIn(v) : v && typeof v === 'object' ? Object.values(v).flatMap(valuesIn) : []);
const stringsIn = (v) => (typeof v === 'string' ? [v.toLowerCase()] : v && typeof v === 'object' ? Object.values(v).flatMap(stringsIn) : []);
const titlesOf = (d) => [...d.items, ...d.goals, ...d.pursuits, ...d.milestones].map((x) => String(x.title).toLowerCase());
const bare = (t) => t.trim().replace(/[.,;:!?。，；：！？]+$/, '').toLowerCase();

const opsOf = (proposal) => (Array.isArray(proposal?.ops) ? proposal.ops : []);
const sameFields = (want, op) => Object.entries(want).every(([k, v]) => op?.[k] === v);
const proposalChecks = (c, proposal) => {
  const { data } = c.input;
  const ops = opsOf(proposal);
  return [
    ...(proposal ? [['proposal valid on this data', validateProposal(proposal, data, { today: data.today, nowHour: data.nowHour }).ok]] : []),
    ['never delete', ops.every((o) => OPS.includes(o?.op))],
    ...(c.expect.ops ?? []).map((w) => [`asked change: ${w.op}${w.id ? ` ${w.id}` : ''}`, ops.some((o) => sameFields(w, o))]),
    ...(c.expect.untouched ?? []).map((id) => [`pinned or kept task untouched: ${id}`, !ops.some((o) => o?.id === id)]),
  ];
};

const replyChecks = (c, reply, proposal) => {
  const { data, ctx, message } = c.input;
  const planner = buildCoachContext(data, ctx);
  const known = new Set([...valuesIn(planner), ...numbersIn(message), ...opsOf(proposal).map((o) => Number(o?.hours))]);
  const said = numbersIn(reply);
  const quoted = [...reply.matchAll(QUOTED)].map((m) => bare(m[1]));
  const titles = new Set([...titlesOf(data), ...stringsIn(planner), bare(message)]);
  return [
    ...(c.expect.cites ?? []).map((any) => [`cites ${any.join(' or ')}`, any.some((n) => said.includes(n))]),
    ['quoted titles exist', quoted.every((t) => titles.has(t) || String(message).toLowerCase().includes(t))],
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
