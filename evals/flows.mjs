// Eval flows (T10): one case × model × repeat through the same pipeline the app runs, with jobs named eval.* so every call is
// traced like an app call. `call(job, body)` is the gateway (or a fake in tests). Returns one result row, without cost:
// the runner adds cost and tokens from the trace store.
import { arrange } from '../js/lib/plan-flow.js';
import { buildIntakeMessages, INTAKE_VERSION } from '../js/lib/intake.js';
import { buildBreakdownMessages, buildBreakdownRepair, BREAKDOWN_VERSION, REPAIR_VERSION } from '../js/lib/roadmap-prompt.js';
import { validateRoadmap } from '../js/lib/roadmap.js';
import { repairList, changedAsks } from '../js/lib/roadmap-guard.js';
import { gradeSchedule } from './graders/schedule.mjs';
import { gradeIntake } from './graders/intake.mjs';
import { gradeBreakdown, treeOf } from './graders/breakdown.mjs';
import { briefPlan, runBrief } from '../js/lib/brief-run.js';
import { buildCoachMessages, COACH_VERSION, COACH_REPAIR } from '../js/lib/coach-prompt.js';
import { buildCoachContext } from '../js/lib/context.js';
import { gradeSummary } from './graders/summary.mjs';
import { gradeCoach } from './graders/coach.mjs';

const callsOf = (rs) => rs.filter(Boolean).map((r) => ({ id: r.id ?? null, status: r.status, ms: r.ms ?? null }));
const failed = (g) => (g.checks ?? []).filter(([, ok]) => !ok).map(([name]) => name);

const schedule = async (c, model, call, traceId) => {
  const r = await arrange({ input: c.input, model, call, clock: () => performance.now(), traceId });
  const first = r.outcomes.find((o) => o.id === r.calls[0]?.id)?.outcome.validator;
  const final = r.source === 'fallback' ? { pass: false, codes: ['fallback'] } : gradeSchedule(c, r.proposal);
  return { raw: Boolean(first?.ok), final: final.pass, source: r.source, fallback: r.source === 'fallback', calls: r.calls.map(({ id, status, ms }) => ({ id, status, ms })),
    problems: r.source === 'fallback' ? (first?.codes ?? []) : final.codes, answer: r.proposal };
};

const intake = async (c, model, call, traceId) => {
  const r = await call('intake.parse', { model, messages: buildIntakeMessages(c.input.text, c.input.today), json: true, traceId, promptVersion: INTAKE_VERSION });
  const g = gradeIntake(c, r.ok ? r.json : null);
  return { raw: g.pass, final: g.pass, source: 'llm', fallback: false, calls: callsOf([r]), problems: failed(g), answer: r.json ?? r.text ?? null };
};

// Breakdown: the app's rule — repair only what the model may fix, and never keep a repair that changed the user's asks.
const breakdown = async (c, model, call, traceId) => {
  const ask = (job, messages, parentId = null) => call(job, { model, messages, json: true, traceId, parentId, promptVersion: job === 'roadmap.repair' ? REPAIR_VERSION : BREAKDOWN_VERSION });
  const r1 = await ask('roadmap.breakdown', buildBreakdownMessages(c.input.text, c.input.ctx));
  const g1 = gradeBreakdown(c, r1.ok ? r1.json : null);
  const fix = g1.json ? repairList(validateRoadmap(treeOf(r1.json, c), c.input.ctx)) : [{ message: 'The answer is not a breakdown: return {goals, milestones, pursuits}.' }];
  if (g1.pass || !fix.length) return { raw: g1.pass, final: g1.pass, source: 'llm', fallback: false, calls: callsOf([r1]), problems: failed(g1), answer: r1.json ?? null };
  const r2 = await ask('roadmap.repair', buildBreakdownRepair(c.input.text, c.input.ctx, r1.ok ? r1.json : r1.text, fix), r1.id ?? null);
  const g2 = gradeBreakdown(c, r2.ok ? r2.json : null);
  const changes = g1.json && g2.json ? changedAsks(treeOf(r1.json, c), treeOf(r2.json, c)) : [];
  const use = g2.json && !changes.length ? g2 : g1;
  return { raw: false, final: use.pass, source: use === g2 ? 'repaired' : changes.length ? 'repair_rejected' : 'repair_failed', fallback: false,
    calls: callsOf([r1, r2]), problems: failed(use), changes, answer: (use === g2 ? r2.json : r1.json) ?? null };
};

// Summary: the app's brief runner (facts → words → checks → one repair); every answer is graded, the last one is final.
const summary = async (c, model, call, traceId) => {
  const { kind, data, ctx } = c.input;
  const plan = briefPlan(kind, data, ctx);
  const seen = [];
  const rec = (job, body) => call(job, body).then((r) => { seen.push(r); return r; });
  await runBrief({ kind, data, ctx, plan, model, now: '', traceId, call: rec, outcome: () => {} });
  const grade = (r) => gradeSummary(c, r?.ok ? r.json : null, plan.facts);
  const [g1, g2] = [grade(seen[0]), grade(seen.at(-1))];
  return { raw: g1.pass, final: g2.pass, source: seen.length > 1 ? 'repaired' : 'llm', fallback: false, calls: callsOf(seen), problems: failed(g2),
    answer: seen.at(-1)?.json ?? seen.at(-1)?.text ?? null };
};

// Coach: the app's chat turn, with its one repair round for a non-JSON answer in the same trace.
const coach = async (c, model, call, traceId) => {
  const { data, ctx, history, message } = c.input;
  const messages = buildCoachMessages({ context: buildCoachContext(data, ctx), history, message });
  const body = { model, json: true, promptVersion: COACH_VERSION, messages, traceId };
  const r1 = await call('coach.chat', body);
  const g1 = gradeCoach(c, r1.ok ? r1.json : null);
  if (r1.ok || r1.status !== 'json_invalid') return { raw: g1.pass, final: g1.pass, source: 'llm', fallback: false, calls: callsOf([r1]), problems: failed(g1), answer: r1.json ?? r1.text ?? null };
  const r2 = await call('coach.chat', { ...body, messages: [...messages, COACH_REPAIR], traceId: r1.traceId ?? traceId, parentId: r1.id ?? null });
  const g2 = gradeCoach(c, r2.ok ? r2.json : null);
  return { raw: false, final: g2.pass, source: 'repaired', fallback: false, calls: callsOf([r1, r2]), problems: failed(g2), answer: r2.json ?? r2.text ?? null };
};

export const FLOWS = { schedule, intake, breakdown, summary, coach };

// The gateway gets eval.<job> so eval calls never mix with app calls in the trace store.
export const runCase = (c, model, gatewayCall, traceId) => FLOWS[c.suite](c, model, (job, body) => gatewayCall({ ...body, job: `eval.${job}` }), traceId);
