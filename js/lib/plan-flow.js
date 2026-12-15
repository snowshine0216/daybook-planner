// Plan flow (pure, D1): planner state → scheduler input, then propose → validate → one repair → greedy fallback.
// The LLM call and the clock are injected. Spans and per-call validator outcomes are returned for the caller to trace.
import { lastDate, windowsFor } from './availability.js';
import { inputErrors } from './schedule-input.js';
import { validateSchedule, llmViolations } from './schedule.js';
import { greedySchedule } from './greedy.js';
import { buildScheduleMessages, buildRepairMessages, parseProposal, SCHEDULE_VERSION } from './schedule-prompt.js';
import { toScheduleInput } from './pursuits.js';
import { newItem, itemHours } from './model.js';

export const DEFAULT_TEMPLATE = Object.freeze({ weekday: [[7, 8], [19, 22]], weekend: [[9, 12], [14, 18]], dailyCapHours: 3 });
export const HORIZON_DAYS = 7;

const clip = (windows, from) => windows.map(([a, b]) => [Math.max(a, from), b]).filter(([a, b]) => a < b);

// Busy = every timed task in the horizon (linked blocks included); today starts after the current hour.
export const buildScheduleInput = ({ today, nowHour = 0, pursuits, items, template = DEFAULT_TEMPLATE, overrides = {}, pins = [], days = HORIZON_DAYS }) => {
  const availability = template.byDay ? { byDay: template.byDay } : { weekday: template.weekday, weekend: template.weekend };
  const base = { start: today, days, availability, dailyCapHours: template.dailyCapHours, overrides };
  const end = lastDate(base);
  const busy = items.filter((i) => i.date && i.date >= today && i.date <= end && Number.isInteger(i.slot))
    .map((i) => ({ date: i.date, slot: i.slot, hours: itemHours(i), title: i.title }));
  return { ...base, overrides: { ...overrides, [today]: clip(windowsFor(base, today), nowHour + 1) }, busy, pursuits: toScheduleInput(pursuits, items, today), pins };
};

const codes = (vs) => vs.map((v) => v.code);
const NOT_A_PLAN = { code: 'shape', message: 'the answer is not a plan ({blocks, unscheduled})', pin: false };

const check = (input, r, clock) => {
  const t0 = clock();
  const proposal = parseProposal(r.json);
  const own = llmViolations(proposal ? validateSchedule(input, proposal) : [NOT_A_PLAN]);
  return { proposal, own,
    span: { name: 'schedule.validate', kind: 'det', parentId: r.id ?? null, totalMs: clock() - t0, result: { violations: own.length, codes: codes(own) } },
    outcome: { id: r.id, outcome: { validator: { ok: own.length === 0, codes: codes(own) } } } };
};

const logCall = (log, job, r, c) => ({
  calls: [...log.calls, { id: r.id ?? null, job, ok: Boolean(r.ok), status: r.status, ms: r.ms ?? null }],
  spans: c ? [...log.spans, c.span] : log.spans,
  outcomes: c?.outcome.id ? [...log.outcomes, c.outcome] : log.outcomes,
});

const finish = (input, log, source, proposal, traceId) => ({ traceId, source, proposal, violations: validateSchedule(input, proposal), ...log });

const fallback = (input, log, clock, traceId) => {
  const t0 = clock();
  const proposal = greedySchedule(input);
  const span = { name: 'schedule.fallback', kind: 'det', parentId: log.calls.at(-1)?.id ?? null, totalMs: clock() - t0,
    result: { blocks: proposal.blocks.length, short: proposal.unscheduled.reduce((a, u) => a + u.hours, 0) } };
  return finish(input, { ...log, spans: [...log.spans, span] }, 'fallback', proposal, traceId);
};

export const arrange = async ({ input, model, call, clock, traceId }) => {
  const bad = inputErrors(input);
  if (bad.length) return { traceId, source: 'input', proposal: { blocks: [], unscheduled: [] }, violations: bad, calls: [], spans: [], outcomes: [] };
  const send = (job, messages, parentId) => call(job, { model, messages, json: true, traceId, parentId, promptVersion: SCHEDULE_VERSION });
  const r1 = await send('schedule.propose', buildScheduleMessages(input));
  const c1 = r1.ok ? check(input, r1, clock) : null;
  const log1 = logCall({ calls: [], spans: [], outcomes: [] }, 'schedule.propose', r1, c1);
  if (c1 && !c1.own.length) return finish(input, log1, 'llm', c1.proposal, traceId);
  if (!c1) return fallback(input, log1, clock, traceId);
  const r2 = await send('schedule.repair', buildRepairMessages(input, r1.json ?? r1.text, c1.own), r1.id);
  const c2 = r2.ok ? check(input, r2, clock) : null;
  const log2 = logCall(log1, 'schedule.repair', r2, c2);
  return c2 && !c2.own.length ? finish(input, log2, 'repaired', c2.proposal, traceId) : fallback(input, log2, clock, traceId);
};

// Accepted blocks become ordinary task items linked to their pursuit (pursuitId) and to this plan (planId, for undo).
export const proposalToItems = (proposal, pursuits, now, makeId, planId) => proposal.blocks.map((b) => ({
  ...newItem({ title: pursuits.find((p) => p.id === b.pursuitId)?.title ?? b.pursuitId, date: b.date, slot: b.slot, hours: b.hours, category: 'growth' }, now, makeId()),
  pursuitId: b.pursuitId, planId, pinned: Boolean(b.pinned),
}));
