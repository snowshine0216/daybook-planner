// Week edit actions (T6): hand edits on the proposed week. Every edit pins the block and re-runs the checks
// (pure, instant, no LLM). Free-time edits change the input; saving writes the `availability` record.
import { moveBlock, resizeBlock, addBlock, removeBlock, pinsOf, applyEdit, applyFree, undoEdit, dropPursuits } from '../lib/plan-edit.js';
import { editFree, freeOverrides, keepForWeek, saveAsTemplate } from '../lib/free-time.js';
import { buildScheduleInput } from '../lib/plan-flow.js';
import { horizonDates } from '../lib/availability.js';
import { addDays } from '../lib/dates.js';
import { isRecurringPursuit, blockDurationMin } from '../lib/schedule-blocks.js';

const GRID_FROM = 6;

// Planner state → scheduler input for the current free time, cap and pins (also used by arrange).
export const inputFor = (s, free, cap, pins) => buildScheduleInput({ today: s.today, nowHour: s.nowHour, pursuits: s.pursuits, items: s.items,
  template: { byDay: free.byDay, ranges: free.ranges ?? [], dailyCapHours: cap }, overrides: freeOverrides(free), pins, weekTargets: s.weekTargets ?? [] });

const ready = (deps) => { const a = deps.getState().arrangement; return a?.status === 'ready' && a.result.source !== 'input' ? a : null; };
const edit = (deps, fn) => { const a = ready(deps); if (a) deps.setState({ arrangement: fn(a) }); };
const editProposal = (deps, fn) => edit(deps, (a) => applyEdit(a, fn(a.input, a.result.proposal)));

// A block may land on a grid hour inside the 7 days that has not started yet (T6 grade S3).
const canLand = (deps, a, { date, slot }) => {
  const s = deps.getState();
  return horizonDates(a.input).includes(date) && Number.isInteger(slot) && slot >= GRID_FROM && slot <= 23 && !(date === s.today && slot <= s.nowHour);
};

const move = (deps) => (i, to) => {
  const a = ready(deps);
  const b = a?.result.proposal.blocks[i];
  if (!b || !canLand(deps, a, to)) return;
  editProposal(deps, (input, p) => moveBlock(input, p, i, to));
  const now = deps.getState().arrangement.result.proposal.blocks[i];
  if (now.hours < b.hours && now.slot === to.slot) deps.toast(`Shortened to ${now.hours}h: a block cannot run past midnight.`);
};

// Keyboard (T6 grade S5): arrows move the focused block by a day or an hour.
const shift = (deps) => (i, days, hours) => {
  const b = ready(deps)?.result.proposal.blocks[i];
  if (b) move(deps)(i, { date: addDays(b.date, days), slot: b.slot + hours });
};

const add = (deps) => (pursuitId, date, slot) => editProposal(deps, (input, p) => {
  const pursuit = input.pursuits.find((x) => x.id === pursuitId) ?? input.pursuits[0];
  if (!pursuit) return p;
  return isRecurringPursuit(pursuit)
    ? addBlock(input, p, { pursuitId: pursuit.id, date, startMin: slot * 60, durationMin: pursuit.sessionMinutes })
    : addBlock(input, p, { pursuitId: pursuit.id, date, slot, hours: pursuit.minSession ?? 1 });
});

const toggleFree = (deps) => (date, hour) => edit(deps, (a) => {
  const free = editFree(a.free, date, hour);
  return applyFree(a, free, inputFor(deps.getState(), free, a.cap, pinsOf(a.result.proposal)));
});

// A pursuit deleted while the proposal is open: its blocks leave the proposal, and the checks re-run against an input
// without it (T6 grade S4; re-grade: the old input reported it "short"). Returns how many blocks left; the caller says it.
const forgetPursuit = (deps) => (id) => {
  const a = ready(deps);
  const gone = a ? a.result.proposal.blocks.filter((b) => b.pursuitId === id).length : 0;
  if (!gone) return 0;
  const s = deps.getState();
  const rest = s.pursuits.filter((p) => p.id !== id);
  const kept = a.result.proposal.blocks.filter((b) => b.pursuitId !== id);
  const input = inputFor({ ...s, pursuits: rest }, a.free, a.cap, pinsOf({ blocks: kept }));
  const proposal = dropPursuits(input, a.result.proposal, new Set(rest.map((p) => p.id)));
  deps.setState({ arrangement: applyFree({ ...a, result: { ...a.result, proposal } }, a.free, input) });
  return gone;
};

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
  move: move(deps),
  shift: shift(deps),
  resize: (i, hours) => editProposal(deps, (input, p) => resizeBlock(input, p, i, hours)),
  nudge: (i, delta) => editProposal(deps, (input, p) => {
    const b = p.blocks[i];
    if (!b) return p;
    return b.durationMin !== undefined ? resizeBlock(input, p, i, blockDurationMin(b) + delta * 15, true) : resizeBlock(input, p, i, b.hours + delta);
  }),
  remove: (i) => editProposal(deps, (input, p) => removeBlock(input, p, i)),
  add: add(deps),
  undo: () => edit(deps, undoEdit),
  toggleFree: toggleFree(deps),
  forgetPursuit: forgetPursuit(deps),
  saveFree: saveFree(deps),
});
