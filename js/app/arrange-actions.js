// Arrange actions (T5): build the input from the planner, run the plan flow through the gateway client,
// write spans and outcomes to the trace, accept → linked task items (undo removes them).
import { arrange, buildScheduleInput, proposalToItems, DEFAULT_TEMPLATE } from '../lib/plan-flow.js';

const elapsed = (now, from) => Date.parse(now) - Date.parse(from);
const lastCall = (a) => a.result.calls.filter((c) => c.id).at(-1);

const run = (deps) => async (model, cap) => {
  const s = deps.getState();
  const input = buildScheduleInput({ today: s.today, nowHour: s.nowHour, pursuits: s.pursuits, items: s.items, template: { ...DEFAULT_TEMPLATE, dailyCapHours: cap } });
  if (!input.pursuits.length) { deps.toast('No pursuit needs time this week: add a deadline, or everything is planned.'); return; }
  const traceId = `pl_${deps.makeId('arrange')}`;
  deps.setState({ arrangement: { status: 'running', model }, planModel: model, planCap: cap });
  const result = await arrange({ input, model, call: deps.llm.call, clock: deps.clock, traceId });
  result.spans.forEach((span) => deps.llm.span({ traceId, ...span }));
  result.outcomes.forEach((o) => deps.llm.outcome(o.id, o.outcome));
  deps.setState({ arrangement: { status: 'ready', model, input, result, readyAt: deps.now() } });
};

const report = (deps, a, action, extra) => {
  const call = lastCall(a);
  if (call) deps.llm.outcome(call.id, { user: { action, source: a.result.source, ...extra } });
  deps.llm.span({ traceId: a.result.traceId, parentId: call?.id ?? null, name: `schedule.${action === 'accepted' ? 'apply' : 'discard'}`, kind: 'user',
    totalMs: elapsed(deps.now(), a.readyAt), result: { action, ...extra } });
};

const accept = (deps) => async () => {
  const a = deps.getState().arrangement;
  if (a?.status !== 'ready' || a.result.source === 'input') return;
  const planId = deps.makeId('plan');
  const items = proposalToItems(a.result.proposal, deps.getState().pursuits, deps.now(), () => deps.makeId('item'), planId);
  const written = await Promise.all(items.map((i) => deps.put('items', i)));
  if (!written.every(Boolean)) { items.forEach((i) => deps.remove('items', i.id)); return; } // all or nothing; the proposal stays
  report(deps, a, 'accepted', { blocks: items.length, planId });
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
