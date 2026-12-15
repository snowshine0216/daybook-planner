// Week edit actions (T6): hand edits on the proposed week. Every edit pins the block and re-runs the checks
// (pure, instant, no LLM). Free-time edits change the input; saving writes the `availability` record.
import { moveBlock, resizeBlock, addBlock, removeBlock, pinsOf, applyEdit, undoEdit, revalidate } from '../lib/plan-edit.js';
import { editFree, freeOverrides, keepForWeek, saveAsTemplate } from '../lib/free-time.js';
import { buildScheduleInput } from '../lib/plan-flow.js';

// Planner state → scheduler input for the current free time, cap and pins (also used by arrange).
export const inputFor = (s, free, cap, pins) => buildScheduleInput({ today: s.today, nowHour: s.nowHour, pursuits: s.pursuits, items: s.items,
  template: { byDay: free.byDay, dailyCapHours: cap }, overrides: freeOverrides(free), pins, weekTargets: s.weekTargets ?? [] });

const ready = (deps) => { const a = deps.getState().arrangement; return a?.status === 'ready' && a.result.source !== 'input' ? a : null; };
const edit = (deps, fn) => { const a = ready(deps); if (a) deps.setState({ arrangement: fn(a) }); };
const editProposal = (deps, fn) => edit(deps, (a) => applyEdit(a, fn(a.input, a.result.proposal)));

const add = (deps) => (pursuitId, date, slot) => editProposal(deps, (input, p) => {
  const pursuit = input.pursuits.find((x) => x.id === pursuitId) ?? input.pursuits[0];
  return pursuit ? addBlock(input, p, { pursuitId: pursuit.id, date, slot, hours: pursuit.minSession ?? 1 }) : p;
});

const toggleFree = (deps) => (date, hour) => edit(deps, (a) => {
  const free = editFree(a.free, date, hour);
  return revalidate({ ...a, free, edited: true }, inputFor(deps.getState(), free, a.cap, pinsOf(a.result.proposal)));
});

const saveFree = (deps) => async (kind) => {
  const a = ready(deps);
  if (!a) return;
  const record = { ...(kind === 'template' ? saveAsTemplate(a.free) : keepForWeek(a.free)), updatedAt: deps.now() };
  if (!(await deps.put('availability', record))) return; // the store said why; the edits stay
  deps.setState((s) => ({ arrangement: s.arrangement && { ...s.arrangement, free: { byDay: record.byDay, overrides: record.overrides, edits: {} } } }));
  deps.toast(kind === 'template' ? 'Saved as your weekly free time.' : 'Free time kept for these dates.');
};

export const createWeekEditActions = (deps) => ({
  setMode: (mode) => edit(deps, (a) => ({ ...a, mode })),
  move: (i, { date, slot }) => editProposal(deps, (input, p) => moveBlock(input, p, i, { date, slot })),
  resize: (i, hours) => editProposal(deps, (input, p) => resizeBlock(input, p, i, hours)),
  nudge: (i, delta) => editProposal(deps, (input, p) => (p.blocks[i] ? resizeBlock(input, p, i, p.blocks[i].hours + delta) : p)),
  remove: (i) => editProposal(deps, (input, p) => removeBlock(input, p, i)),
  add: add(deps),
  undo: () => edit(deps, undoEdit),
  toggleFree: toggleFree(deps),
  saveFree: saveFree(deps),
});
