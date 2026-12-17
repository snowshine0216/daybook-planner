// Plan flow (pure, D1): planner state → scheduler input, then propose → validate → one repair → greedy fallback.
// The LLM call and the clock are injected. Spans and per-call validator outcomes are returned for the caller to trace.
import { lastDate, windowsFor, windowToMin, horizonDates } from './availability.js';
import { formatMin, isTimedItem, itemStartMin, itemDurationMin } from './time.js';
import { blockStartMin, blockDurationMin, isRecurringPursuit } from './schedule-blocks.js';
import { weekKeyOf } from './roadmap-weeks.js';
import { weekday, startOfWeek } from './dates.js';
import { inputErrors } from './schedule-input.js';
import { validateSchedule, llmViolations } from './schedule.js';
import { greedySchedule } from './greedy.js';
import { buildScheduleMessages, buildRepairMessages, parseProposal, SCHEDULE_VERSION } from './schedule-prompt.js';
import { toScheduleInput, stillAhead } from './pursuits.js';
import { newItem, itemHours } from './model.js';

export const DEFAULT_TEMPLATE = Object.freeze({ weekday: [[7, 8], [19, 22]], weekend: [[9, 12], [14, 18]], dailyCapHours: 3 });
export const HORIZON_DAYS = 7;

const clip = (windows, fromHour) => windows.map((w) => {
  const m = windowToMin(w);
  if (!m) return null;
  const [a, b] = [Math.max(m[0], fromHour * 60), m[1]];
  if (a >= b) return null;
  return a % 60 === 0 && b % 60 === 0 && typeof w[0] === 'number' ? [a / 60, b / 60] : [formatMin(a), formatMin(b)];
}).filter(Boolean);

const dayNo = (d) => Date.UTC(...d.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0))) / 86400000;

// Hours already planned for pursuits per date: they count toward the cap (T5 grade B1). Today counts every linked block, done or
// passed (T5 re-grade NS2: the cap is pursuit hours on that day); later days count the open ones.
const linkedIn = (items, today, end) => items.filter((i) => i.pursuitId && isTimedItem(i) && i.date >= today && i.date <= end);
const plannedByDate = (items, today, end) => linkedIn(items, today, end)
  .filter((i) => i.date === today || i.status !== 'done')
  .reduce((acc, i) => ({ ...acc, [i.date]: (acc[i.date] ?? 0) + itemHours(i) }), {});

// Hours of a pursuit already placed in the 7 days (open ahead or done): no longer in its effort, and they use up its share.
const placedIn = (p, items, today, nowHour, end) => linkedIn(items, today, end)
  .filter((i) => i.pursuitId === p.id && (i.status === 'done' || stillAhead(i, today, nowHour))).reduce((a, i) => a + itemHours(i), 0);
const ask = (p, hours) => (hours < p.effortHours ? { ...p, effortHours: hours, laterHours: p.effortHours - hours } : p);

// Due after the horizon: ask for an even-pace share of the 7 days, less what is already placed in them (T5 grade S2, NS1).
const share = (p, items, { today, nowHour, end, days }) => {
  if (p.deadline <= end) return p;
  const placed = placedIn(p, items, today, nowHour, end);
  const pace = Math.max(p.minSession ?? 1, Math.ceil(((p.effortHours + placed) * days) / (dayNo(p.deadline) - dayNo(today) + 1)));
  return ask(p, Math.max(0, Math.min(p.effortHours, pace - placed)));
};

// With week targets (T7): this week's target plus the next week's pro rata, less the hours this week already holds
// (before today, or placed in the 7 days: T5 re-grade NS1).
const targetShare = (p, targets, items, { today, nowHour, end }) => {
  const mine = targets.filter((t) => t.pursuitId === p.id);
  if (!mine.length) return null;
  const [w0, w1] = [weekKeyOf(today), weekKeyOf(end)];
  const hoursIn = (w) => mine.filter((t) => t.weekKey === w).reduce((a, t) => a + t.hours, 0);
  const daysNext = w1 === w0 ? 0 : weekday(end) + 1;
  const before = items.filter((i) => i.pursuitId === p.id && i.date && i.date >= startOfWeek(today) && i.date < today).reduce((a, i) => a + itemHours(i), 0);
  const want = Math.ceil(hoursIn(w0) + (hoursIn(w1) * daysNext) / 7) - before - placedIn(p, items, today, nowHour, end);
  return ask(p, Math.max(0, Math.min(p.effortHours, want)));
};

const toAsk = (pursuits, items, weekTargets, w, dates) => toScheduleInput(pursuits, items, w.today, w.nowHour, dates)
  .map((p) => (isRecurringPursuit(p) ? p : targetShare(p, weekTargets, items, w) ?? share(p, items, w)))
  .filter((p) => isRecurringPursuit(p) || p.effortHours > 0);

const busyEntry = (i) => {
  const [startMin, durationMin] = [itemStartMin(i), itemDurationMin(i)];
  return startMin % 60 === 0 && durationMin % 60 === 0
    ? { date: i.date, slot: startMin / 60, hours: durationMin / 60, title: i.title }
    : { date: i.date, slot: Math.floor(startMin / 60), hours: itemHours(i), startMin, durationMin, title: i.title };
};

// Busy = every timed task in the horizon (linked blocks included); today starts after the current hour.
export const buildScheduleInput = ({ today, nowHour = 0, pursuits, items, template = DEFAULT_TEMPLATE, overrides = {}, pins = [], days = HORIZON_DAYS, weekTargets = [] }) => {
  const availability = template.byDay ? { byDay: template.byDay, ...(template.ranges?.length ? { ranges: template.ranges } : {}) } : { weekday: template.weekday, weekend: template.weekend };
  const base = { start: today, days, availability, dailyCapHours: template.dailyCapHours, overrides };
  const dates = horizonDates(base);
  const end = lastDate(base);
  const busy = items.filter((i) => i.date && i.date >= today && i.date <= end && isTimedItem(i)).map(busyEntry);
  return { ...base, overrides: { ...overrides, [today]: clip(windowsFor(base, today), nowHour + 1) }, busy, planned: plannedByDate(items, today, end),
    pursuits: toAsk(pursuits, items, weekTargets, { today, nowHour, end, days }, dates), pins };
};

const codes = (vs) => vs.map((v) => v.code);
const NOT_A_PLAN = { code: 'shape', message: 'the answer is not a plan ({blocks, unscheduled})', pin: false };

// The model answered: a plan, or text that was not JSON (which still gets its repair round, T5 grade S6).
const answered = (r) => Boolean(r.ok) || r.status === 'json_invalid';

const check = (input, r, clock) => {
  const t0 = clock();
  const proposal = parseProposal(r.ok ? r.json : null);
  const own = llmViolations(proposal ? validateSchedule(input, proposal) : [NOT_A_PLAN]);
  return { proposal, own,
    span: { name: 'schedule.validate', kind: 'det', parentId: r.id ?? null, totalMs: clock() - t0, result: { violations: own.length, codes: codes(own) } },
    outcome: { id: r.id, outcome: { validator: { ok: own.length === 0, codes: codes(own) } } } };
};

// A call that never answered still gets a validator outcome naming why (T5 grade N3).
const callOutcome = (r, c) => (c ? c.outcome : { id: r.id, outcome: { validator: { ok: false, codes: [r.status] } } });
const logCall = (log, job, r, c) => ({
  calls: [...log.calls, { id: r.id ?? null, job, ok: Boolean(r.ok), status: r.status, ms: r.ms ?? null }],
  spans: c ? [...log.spans, c.span] : log.spans,
  outcomes: r.id ? [...log.outcomes, callOutcome(r, c)] : log.outcomes,
});
const withOutcome = (log, id, outcome) => (id ? { ...log, outcomes: [...log.outcomes, { id, outcome }] } : log);

const finish = (input, log, source, proposal, traceId, reason = null) => ({ traceId, source, ...(reason ? { reason } : {}), proposal, violations: validateSchedule(input, proposal), ...log });

// reason: 'no_answer' (timeouts, errors) or 'broke_rules' (answers that failed the checks), for honest wording (S7).
const fallback = (input, log, clock, traceId) => {
  const t0 = clock();
  const proposal = greedySchedule(input);
  const last = log.calls.at(-1)?.id ?? null;
  const span = { name: 'schedule.fallback', kind: 'det', parentId: last, totalMs: clock() - t0,
    result: { blocks: proposal.blocks.length, short: proposal.unscheduled.reduce((a, u) => a + u.hours, 0) } };
  const reason = log.spans.some((s) => s.name === 'schedule.validate') ? 'broke_rules' : 'no_answer';
  return finish(input, withOutcome({ ...log, spans: [...log.spans, span] }, last, { fallback: true }), 'fallback', proposal, traceId, reason);
};

const repairSpan = (r1, c1, clock, t0) => ({ name: 'schedule.repair', kind: 'det', parentId: r1.id ?? null, totalMs: clock() - t0, result: { codes: codes(c1.own) } });

export const arrange = async ({ input, model, call, clock, traceId }) => {
  const bad = inputErrors(input);
  if (bad.length) return { traceId, source: 'input', proposal: { blocks: [], unscheduled: [] }, violations: bad, calls: [], spans: [], outcomes: [] };
  const send = (job, messages, parentId) => call(job, { model, messages, json: true, traceId, parentId, promptVersion: SCHEDULE_VERSION });
  const r1 = await send('schedule.propose', buildScheduleMessages(input));
  const c1 = answered(r1) ? check(input, r1, clock) : null;
  const log1 = logCall({ calls: [], spans: [], outcomes: [] }, 'schedule.propose', r1, c1);
  if (c1 && !c1.own.length) return finish(input, log1, 'llm', c1.proposal, traceId);
  if (!c1) return fallback(input, log1, clock, traceId);
  const t0 = clock();
  const messages = buildRepairMessages(input, r1.ok ? r1.json : r1.text, c1.own);
  const r2 = await send('schedule.repair', messages, r1.id);
  const c2 = answered(r2) ? check(input, r2, clock) : null;
  const log2 = withOutcome(logCall({ ...log1, spans: [...log1.spans, repairSpan(r1, c1, clock, t0)] }, 'schedule.repair', r2, c2), r2.id && r1.id, { repairedBy: r2.id });
  return c2 && !c2.own.length ? finish(input, log2, 'repaired', c2.proposal, traceId) : fallback(input, log2, clock, traceId);
};

// Accepted blocks become ordinary task items linked to their pursuit (pursuitId) and to this plan (planId, for undo).
export const proposalToItems = (proposal, pursuits, now, makeId, planId) => proposal.blocks.map((b) => ({
  ...newItem({ title: pursuits.find((p) => p.id === b.pursuitId)?.title ?? b.pursuitId, date: b.date,
    startMin: blockStartMin(b), durationMin: blockDurationMin(b), category: 'growth' }, now, makeId()),
  pursuitId: b.pursuitId, planId, pinned: Boolean(b.pinned),
}));
