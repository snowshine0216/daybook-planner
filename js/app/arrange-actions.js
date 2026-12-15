// Arrange actions (T5): build the input from the planner, run the plan flow through the gateway client,
// write spans and outcomes to the trace, accept → linked task items (undo removes them).
import { arrange, proposalToItems, DEFAULT_TEMPLATE } from '../lib/plan-flow.js';
import { pinsOf, markPins } from '../lib/plan-edit.js';
import { checkSummary } from '../lib/schedule.js';
import { availabilityOf } from '../lib/free-time.js';
import { inputFor } from './week-edit-actions.js';

const elapsed = (now, from) => Date.parse(now) - Date.parse(from);
const lastCall = (a) => a.result.calls.filter((c) => c.id).at(-1);

// Regenerate = arrange again with the open proposal's pins and free-time edits; the old call is reported "regenerated".
const run = (deps) => async (model, cap) => {
  const s = deps.getState();
  const prev = s.arrangement?.status === 'ready' && s.arrangement.result.source !== 'input' ? s.arrangement : null;
  const free = prev?.free ?? availabilityOf(s.availability, DEFAULT_TEMPLATE);
  const pins = prev ? pinsOf(prev.result.proposal) : [];
  const input = inputFor(s, free, cap, pins);
  if (!input.pursuits.length) { deps.toast('No pursuit needs time this week: add a deadline, or everything is planned.'); return; }
  if (prev) report(deps, prev, 'regenerated', { pins: pins.length });
  const traceId = `pl_${deps.makeId('arrange')}`;
  deps.setState({ arrangement: { status: 'running', model }, planModel: model, planCap: cap });
  const result = await arrange({ input, model, call: deps.llm.call, clock: deps.clock, traceId });
  result.spans.forEach((span) => deps.llm.span({ traceId, ...span }));
  result.outcomes.forEach((o) => deps.llm.outcome(o.id, o.outcome));
  const proposal = markPins(result.proposal, pins);
  // Checks already red before any hand edit; a check that turns red later is "from your edit".
  const baseline = checkSummary(input, proposal, result.violations).filter((c) => !c.ok).map((c) => c.id);
  deps.setState({ arrangement: { status: 'ready', mode: 'move', model, cap, free, input, history: [], baseline,
    result: { ...result, proposal }, readyAt: deps.now() } });
};

const SPAN = { accepted: 'schedule.apply', discarded: 'schedule.discard', regenerated: 'schedule.regenerate' };
const report = (deps, a, action, extra) => {
  const call = lastCall(a);
  if (call) deps.llm.outcome(call.id, { user: { action, source: a.result.source, ...extra } });
  deps.llm.span({ traceId: a.result.traceId, parentId: call?.id ?? null, name: SPAN[action], kind: 'user',
    totalMs: elapsed(deps.now(), a.readyAt), result: { action, ...extra } });
};

const accept = (deps) => async () => {
  const a = deps.getState().arrangement;
  if (a?.status !== 'ready' || a.result.source === 'input') return;
  const planId = deps.makeId('plan');
  const items = proposalToItems(a.result.proposal, deps.getState().pursuits, deps.now(), () => deps.makeId('item'), planId);
  const written = await Promise.all(items.map((i) => deps.put('items', i)));
  if (!written.every(Boolean)) { items.forEach((i) => deps.remove('items', i.id)); return; } // all or nothing; the proposal stays
  report(deps, a, 'accepted', { blocks: items.length, planId, edited: Boolean(a.edited), warnings: a.result.violations.length });
  deps.setState({ arrangement: null });
  deps.toast(`Added ${items.length} block${items.length === 1 ? '' : 's'} to your week.`, () => items.forEach((i) => deps.remove('items', i.id)));
};

const discard = (deps) => () => {
  const a = deps.getState().arrangement;
  if (a?.status === 'ready') report(deps, a, 'discarded', {});
  deps.setState({ arrangement: null });
};

// Names must not collide with the intake actions: both sets are merged into one `plan` object (T4 re-grade D1).
export const createArrangeActions = (deps) => ({ arrange: run(deps), acceptArrangement: accept(deps), discardArrangement: discard(deps) });
