// Arrange actions (T5): build the input from the planner, run the plan flow through the gateway client,
// write spans and outcomes to the trace, accept → linked task items (undo removes them).
import { arrange, proposalToItems, DEFAULT_TEMPLATE } from '../lib/plan-flow.js';
import { pinsOf, markPins, pinIssues, dropPursuits, revalidate } from '../lib/plan-edit.js';
import { checkSummary, validateSchedule } from '../lib/schedule.js';
import { availabilityOf, capOf, CAP_ID, keepForWeek } from '../lib/free-time.js';
import { overduePursuits } from '../lib/pursuits.js';
import { inputFor } from './week-edit-actions.js';

const elapsed = (now, from) => Date.parse(now) - Date.parse(from);
const lastCall = (a) => a.result.calls.filter((c) => c.id).at(-1);
const clampCap = (cap) => Math.min(12, Math.max(1, Math.floor(Number(cap)) || 3));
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

// A new "Max hours a day" is saved, so Goals and a reload use the same cap (T7 grade S4); the box saves on change (NEW-3).
const saveCap = (deps, s, cap) => ((capOf(s.availability) ?? 3) !== cap ? deps.put('availability', { id: CAP_ID, hours: cap }) : null);
const setCap = (deps) => async (raw) => {
  const cap = clampCap(raw);
  deps.setState({ planCap: cap });
  await saveCap(deps, deps.getState(), cap);
};
const start = (deps, s, model, cap) => {
  deps.setState({ arrangement: { status: 'running', model }, planModel: model, planCap: cap });
  saveCap(deps, s, cap);
};

// Regenerate = arrange again with the open proposal's pins and free-time edits; the old call is reported "regenerated".
const run = (deps) => async (model, rawCap) => {
  const s = deps.getState();
  const cap = clampCap(rawCap);
  const prev = isOpen(s.arrangement) ? s.arrangement : null;
  const free = prev?.free ?? availabilityOf(s.availability, DEFAULT_TEMPLATE);
  const pins = prev ? pinsOf(prev.result.proposal) : [];
  // Pins the scheduler cannot take: keep the proposal and the edits, and name the block (T6 grade S2).
  const issues = pinIssues(pins, s.pursuits);
  if (issues.length) { deps.toast(issues.join(' ')); return; }
  const input = inputFor(s, free, cap, pins);
  const overdue = overduePursuits(s.pursuits, s.items, s.today);
  if (!input.pursuits.length) { deps.toast(nothingToPlan(overdue)); return; }
  if (prev) report(deps, prev, 'regenerated', { pins: pins.length });
  const traceId = `pl_${deps.makeId('arrange')}`;
  start(deps, s, model, cap);
  const result = await arrange({ input, model, call: deps.llm.call, clock: deps.clock, traceId });
  result.spans.forEach((span) => deps.llm.span({ traceId, ...span }));
  result.outcomes.forEach((o) => deps.llm.outcome(o.id, o.outcome));
  deps.setState({ arrangement: ready(input, model, cap, free, overdue, result, pins, deps.now()) });
};

// The week may have changed since the checks ran (a task added in Day view): re-check against it now (T5 grade S1).
const redIds = (input, proposal, violations) => checkSummary(input, proposal, violations).filter((c) => !c.ok).map((c) => c.id);
const recheck = (deps, a) => {
  const proposal = a.result.proposal;
  const input = inputFor(deps.getState(), a.free, a.cap, pinsOf(proposal));
  const violations = validateSchedule(input, proposal, pinsOf(proposal));
  const fresh = violations.filter((v) => !a.result.violations.some((o) => o.message === v.message));
  if (!fresh.length) return null;
  const before = redIds(a.input, proposal, a.result.violations);
  const weekChanged = redIds(input, proposal, violations).filter((id) => !before.includes(id)); // not "from your edit" (NN1)
  return { ...a, input, weekChanged, result: { ...a.result, violations } };
};

// Blocks of a pursuit deleted since the plan was made are never written (T6 grade S4).
const orphans = (deps, a) => {
  const s = deps.getState();
  const keep = new Set(s.pursuits.map((p) => p.id));
  const gone = a.result.proposal.blocks.filter((b) => !keep.has(b.pursuitId)).length;
  if (!gone) return null;
  const proposal = dropPursuits(a.input, a.result.proposal, keep);
  deps.toast(`${gone} block${gone === 1 ? ' was' : 's were'} for a pursuit no longer in your pursuits: removed. Check the week, then add it.`);
  return revalidate({ ...a, result: { ...a.result, proposal } }, inputFor(s, a.free, a.cap, pinsOf(proposal)));
};

const write = async (deps, a) => {
  const planId = deps.makeId('plan');
  const items = proposalToItems(a.result.proposal, deps.getState().pursuits, deps.now(), () => deps.makeId('item'), planId);
  const written = await Promise.all(items.map((i) => deps.put('items', i)));
  if (written.every(Boolean)) return { planId, items };
  items.forEach((i) => deps.remove('items', i.id)); // all or nothing; the proposal stays
  return null;
};

// Hand edits in the trace: pins carried through a regenerate count as edited (T6 grade N1, T5 NN3).
const editCounts = (a) => {
  const pins = pinsOf(a.result.proposal).length;
  return { edited: Boolean(a.edited) || pins > 0, pins, edits: a.history?.length ?? 0 };
};

const undo = (deps, a, items) => () => {
  items.forEach((i) => deps.remove('items', i.id));
  report(deps, { ...a, readyAt: deps.now() }, 'undone', { after: 'accepted', blocks: items.length });
};

// The arrangement is marked "accepting" before the first await, so a double click writes once (T5 grade B2).
const accept = (deps) => async () => {
  const a = deps.getState().arrangement;
  if (!isOpen(a)) return;
  const cleaned = orphans(deps, a);
  if (cleaned) { deps.setState({ arrangement: cleaned }); return; }
  const changed = recheck(deps, a);
  if (changed) { deps.setState({ arrangement: changed }); deps.toast('Your week changed since this plan: check the red items, then add it anyway if it suits you.'); return; }
  deps.setState({ arrangement: { ...a, status: 'accepting' } });
  const done = await write(deps, a);
  if (!done) { deps.setState({ arrangement: a }); return; }
  if (Object.keys(a.free?.edits ?? {}).length) await deps.put('availability', { ...keepForWeek(a.free), updatedAt: deps.now() });
  report(deps, a, 'accepted', { blocks: done.items.length, planId: done.planId, ...editCounts(a), warnings: a.result.violations.length });
  deps.setState({ arrangement: null });
  deps.toast(`Added ${done.items.length} block${done.items.length === 1 ? '' : 's'} to your week.`, undo(deps, a, done.items));
};

const discard = (deps) => () => {
  const a = deps.getState().arrangement;
  if (isOpen(a)) report(deps, a, 'discarded', {});
  deps.setState({ arrangement: null });
};

// Names must not collide with the intake actions: both sets are merged into one `plan` object (T4 re-grade D1).
export const createArrangeActions = (deps) => ({ arrange: run(deps), acceptArrangement: accept(deps), discardArrangement: discard(deps), setCap: setCap(deps) });
