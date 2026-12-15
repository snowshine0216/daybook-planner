// Arrange actions (T5): build the input from the planner, run the plan flow through the gateway client,
// write spans and outcomes to the trace, accept → linked task items (undo removes them).
import { arrange, proposalToItems, DEFAULT_TEMPLATE } from '../lib/plan-flow.js';
import { pinsOf, markPins } from '../lib/plan-edit.js';
import { checkSummary, validateSchedule } from '../lib/schedule.js';
import { availabilityOf } from '../lib/free-time.js';
import { overduePursuits } from '../lib/pursuits.js';
import { inputFor } from './week-edit-actions.js';

const elapsed = (now, from) => Date.parse(now) - Date.parse(from);
const lastCall = (a) => a.result.calls.filter((c) => c.id).at(-1);
const clampCap = (cap) => Math.min(12, Math.max(1, Math.round(Number(cap)) || 3));
const isOpen = (a) => a?.status === 'ready' && a.result.source !== 'input';

const SPAN = { accepted: 'schedule.apply', discarded: 'schedule.discard', regenerated: 'schedule.regenerate', undone: 'schedule.undo' };
const report = (deps, a, action, extra) => {
  const call = lastCall(a);
  if (call) deps.llm.outcome(call.id, { user: { action, ...(action === 'undone' ? {} : { source: a.result.source }), ...extra } });
  deps.llm.span({ traceId: a.result.traceId, parentId: call?.id ?? null, name: SPAN[action], kind: 'user',
    totalMs: elapsed(deps.now(), a.readyAt), result: { action, ...extra } });
};

const nothingToPlan = (overdue) => (overdue.length
  ? `Nothing to plan: ${overdue.map((p) => `“${p.title}”`).join(', ')} ${overdue.length === 1 ? 'is' : 'are'} past its deadline. Extend the deadline to plan it.`
  : 'No pursuit needs time this week: add a deadline, or everything is planned.');

const ready = (input, model, cap, free, overdue, result, pins, now) => {
  const proposal = markPins(result.proposal, pins);
  // Checks already red before any hand edit; a check that turns red later is "from your edit".
  const baseline = checkSummary(input, proposal, result.violations).filter((c) => !c.ok).map((c) => c.id);
  return { status: 'ready', mode: 'move', model, cap, free, input, overdue, history: [], baseline, result: { ...result, proposal }, readyAt: now };
};

// Regenerate = arrange again with the open proposal's pins and free-time edits; the old call is reported "regenerated".
const run = (deps) => async (model, rawCap) => {
  const s = deps.getState();
  const cap = clampCap(rawCap);
  const prev = isOpen(s.arrangement) ? s.arrangement : null;
  const free = prev?.free ?? availabilityOf(s.availability, DEFAULT_TEMPLATE);
  const pins = prev ? pinsOf(prev.result.proposal) : [];
  const input = inputFor(s, free, cap, pins);
  const overdue = overduePursuits(s.pursuits, s.items, s.today);
  if (!input.pursuits.length) { deps.toast(nothingToPlan(overdue)); return; }
  if (prev) report(deps, prev, 'regenerated', { pins: pins.length });
  const traceId = `pl_${deps.makeId('arrange')}`;
  deps.setState({ arrangement: { status: 'running', model }, planModel: model, planCap: cap });
  const result = await arrange({ input, model, call: deps.llm.call, clock: deps.clock, traceId });
  result.spans.forEach((span) => deps.llm.span({ traceId, ...span }));
  result.outcomes.forEach((o) => deps.llm.outcome(o.id, o.outcome));
  deps.setState({ arrangement: ready(input, model, cap, free, overdue, result, pins, deps.now()) });
};

// The week may have changed since the checks ran (a task added in Day view): re-check against it now (T5 grade S1).
const recheck = (deps, a) => {
  const proposal = a.result.proposal;
  const input = inputFor(deps.getState(), a.free, a.cap, pinsOf(proposal));
  const violations = validateSchedule(input, proposal, pinsOf(proposal));
  const fresh = violations.filter((v) => !a.result.violations.some((o) => o.message === v.message));
  return fresh.length ? { ...a, input, result: { ...a.result, violations } } : null;
};

const write = async (deps, a) => {
  const planId = deps.makeId('plan');
  const items = proposalToItems(a.result.proposal, deps.getState().pursuits, deps.now(), () => deps.makeId('item'), planId);
  const written = await Promise.all(items.map((i) => deps.put('items', i)));
  if (written.every(Boolean)) return { planId, items };
  items.forEach((i) => deps.remove('items', i.id)); // all or nothing; the proposal stays
  return null;
};

const undo = (deps, a, items) => () => {
  items.forEach((i) => deps.remove('items', i.id));
  report(deps, { ...a, readyAt: deps.now() }, 'undone', { after: 'accepted', blocks: items.length });
};

// The arrangement is marked "accepting" before the first await, so a double click writes once (T5 grade B2).
const accept = (deps) => async () => {
  const a = deps.getState().arrangement;
  if (!isOpen(a)) return;
  const changed = recheck(deps, a);
  if (changed) { deps.setState({ arrangement: changed }); deps.toast('Your week changed since this plan: check the red items, then add it anyway if it suits you.'); return; }
  deps.setState({ arrangement: { ...a, status: 'accepting' } });
  const done = await write(deps, a);
  if (!done) { deps.setState({ arrangement: a }); return; }
  report(deps, a, 'accepted', { blocks: done.items.length, planId: done.planId, edited: Boolean(a.edited), warnings: a.result.violations.length });
  deps.setState({ arrangement: null });
  deps.toast(`Added ${done.items.length} block${done.items.length === 1 ? '' : 's'} to your week.`, undo(deps, a, done.items));
};

const discard = (deps) => () => {
  const a = deps.getState().arrangement;
  if (isOpen(a)) report(deps, a, 'discarded', {});
  deps.setState({ arrangement: null });
};

// Names must not collide with the intake actions: both sets are merged into one `plan` object (T4 re-grade D1).
export const createArrangeActions = (deps) => ({ arrange: run(deps), acceptArrangement: accept(deps), discardArrangement: discard(deps) });
