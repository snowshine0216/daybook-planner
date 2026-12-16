// Brief runner (T14): facts (code) → words (LLM, via the injected gateway call) → checks → one repair → a brief record.
// Shared by the app and `npm run brief`. The facts always ship; text that fails the checks is kept out.
import { briefFacts } from './brief-facts.js';
import { buildBriefMessages, parseBrief, checkBrief, repairMessage, BRIEF_VERSION } from './brief-prompt.js';
import { briefId, periodOf } from './briefs.js';
import { nextWeekOps } from './checkin.js';
import { validateProposal } from './proposals.js';

const checked = (r, facts) => {
  if (!r.ok && r.status !== 'json_invalid') return { answered: false, text: null, problems: [`no answer: ${r.error ?? r.status}`] };
  const p = parseBrief(r.ok ? r.json : null);
  const problems = p.ok ? checkBrief(p.text, facts) : ['the answer was not {"text": ...}'];
  return { answered: true, text: problems.length ? null : p.text, problems };
};

const weeklyProposal = (data, ctx) => {
  const ops = nextWeekOps(data, ctx);
  if (!ops.length) return null;
  const v = validateProposal({ ops }, data, { today: ctx.today, nowHour: ctx.nowHour });
  const hours = v.ops.reduce((a, o) => a + o.hours, 0);
  return { summary: `${v.ops.length} block${v.ops.length === 1 ? '' : 's'}, ${hours}h`, ops: v.ops, errors: v.errors, status: v.ok ? 'proposed' : 'invalid' };
};

const ask = async ({ kind, model, traceId, call, outcome }, facts) => {
  const body = { model, json: true, promptVersion: BRIEF_VERSION, messages: buildBriefMessages(kind, facts), traceId };
  const r1 = await call(`brief.${kind}`, body);
  const c1 = checked(r1, facts);
  if (r1.id) outcome(r1.id, { validator: { ok: !c1.problems.length, problems: c1.problems } });
  if (!c1.answered || !c1.problems.length) return { r: r1, c: c1, repaired: false };
  const r2 = await call(`brief.${kind}`, { ...body, messages: [...body.messages, repairMessage(c1.problems)], traceId: r1.traceId ?? traceId, parentId: r1.id });
  const c2 = checked(r2, facts);
  if (r2.id) outcome(r2.id, { validator: { ok: !c2.problems.length, problems: c2.problems } });
  return { r: r2, c: c2, repaired: true };
};

// The code part of a brief: its facts and, for the check-in, next week's checked proposal.
export const briefPlan = (kind, data, ctx) => {
  const proposal = kind === 'weekly' ? weeklyProposal(data, ctx) : null;
  return { facts: briefFacts(kind, data, ctx, proposal?.status === 'proposed' ? proposal.ops : []), proposal };
};

export const runBrief = async (job) => {
  const { kind, data, ctx, model, now } = job;
  const { facts, proposal } = job.plan ?? briefPlan(kind, data, ctx);
  const { r, c, repaired } = await ask(job, facts);
  return { id: briefId(kind, ctx.today), kind, period: periodOf(kind, ctx.today), status: 'ready', model, startedAt: job.startedAt ?? now, updatedAt: now,
    facts, text: c.text, checks: { ok: !c.problems.length, problems: c.problems }, callId: r.id ?? null, traceId: r.traceId ?? job.traceId, ms: r.ms ?? null,
    ...(repaired ? { repaired } : {}), ...(proposal ? { proposal } : {}) };
};
