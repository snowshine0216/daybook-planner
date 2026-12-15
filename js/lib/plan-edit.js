// Manual editing of a proposed week (pure, D10). Every block the user moves, resizes or adds is pinned:
// regenerate keeps it, and violations it causes are the user's ("Add anyway"), never the model's.
import { clampHours } from './model.js';
import { validateSchedule } from './schedule.js';
import { validDate } from './schedule-input.js';

const strip = ({ pursuitId, date, slot, hours }) => ({ pursuitId, date, slot, hours });
export const pinsOf = (proposal) => proposal.blocks.filter((b) => b.pinned).map(strip);

const placed = (blocks, id) => blocks.filter((b) => b.pursuitId === id).reduce((a, b) => a + b.hours, 0);

// After a hand edit, hours not placed are reported as left out (keeping the model's reason where it had one).
const reaccount = (input, blocks, previous = []) => ({
  blocks,
  unscheduled: input.pursuits.map((p) => ({ p, short: Math.max(0, p.effortHours - placed(blocks, p.id)) })).filter((x) => x.short > 0)
    .map(({ p, short }) => ({ pursuitId: p.id, hours: short, reason: previous.find((u) => u.pursuitId === p.id && u.hours === short)?.reason ?? 'left out by you' })),
});

const edit = (input, proposal, blocks) => ({ ...proposal, ...reaccount(input, blocks, proposal.unscheduled ?? []) });
const replaceAt = (blocks, i, b) => blocks.map((x, j) => (j === i ? b : x));

// A drop with no real day or hour (the Inbox, a past cell) or onto the same place changes nothing (T6 grade S1, N2).
export const moveBlock = (input, proposal, i, { date, slot }) => {
  const b = proposal.blocks[i];
  if (!b || !validDate(date) || !Number.isInteger(slot) || (b.date === date && b.slot === slot)) return proposal;
  return edit(input, proposal, replaceAt(proposal.blocks, i, { ...strip(b), date, slot, hours: clampHours(b.hours, slot), pinned: true }));
};

export const resizeBlock = (input, proposal, i, hours) => {
  const b = proposal.blocks[i];
  const next = b ? clampHours(hours, b.slot) : null;
  if (!b || next === b.hours) return proposal;
  return edit(input, proposal, replaceAt(proposal.blocks, i, { ...strip(b), hours: next, pinned: true }));
};

export const addBlock = (input, proposal, b) => edit(input, proposal, [...proposal.blocks, { ...strip(b), hours: clampHours(b.hours, b.slot), pinned: true }]);

export const removeBlock = (input, proposal, i) => edit(input, proposal, proposal.blocks.filter((_, j) => j !== i));

// One-to-one: a pin marks at most one identical block (regenerate returns blocks without the flag).
const same = (a, b) => a.pursuitId === b.pursuitId && a.date === b.date && a.slot === b.slot && a.hours === b.hours;
export const markPins = (proposal, pins) => ({ ...proposal, blocks: proposal.blocks.reduce((acc, b) => {
  const k = acc.left.findIndex((p) => same(p, b));
  return k < 0 ? { ...acc, out: [...acc.out, b] } : { left: acc.left.filter((_, j) => j !== k), out: [...acc.out, { ...b, pinned: true }] };
}, { left: pins, out: [] }).out });

// Arrangement state after a hand edit: checks re-run with the current pins (pure, instant, no LLM).
const checked = (input, proposal) => validateSchedule(input, proposal, pinsOf(proposal));
export const revalidate = (a, input) => ({ ...a, input, result: { ...a.result, violations: checked(input, a.result.proposal) } });

// One undo stack per screen: a step restores the blocks and the free time (T6 grade N3). No-op edits add no step (N2).
const snapshot = (a) => ({ proposal: a.result.proposal, free: a.free, input: a.input });
const pushed = (a) => ({ ...a, edited: true, history: [...(a.history ?? []), snapshot(a)] });

export const applyEdit = (a, proposal) => (proposal === a.result.proposal ? a
  : { ...pushed(a), result: { ...a.result, proposal, violations: checked(a.input, proposal) } });

export const applyFree = (a, free, input) => revalidate({ ...pushed(a), free }, input);

export const undoEdit = (a) => {
  if (!a.history?.length) return a;
  const { proposal, free, input } = a.history.at(-1);
  return { ...a, free, input, history: a.history.slice(0, -1), result: { ...a.result, proposal, violations: checked(input, proposal) } };
};

// A pursuit deleted while the proposal is open: its blocks go (T6 grade S4).
export const dropPursuits = (input, proposal, keep) => (proposal.blocks.every((b) => keep.has(b.pursuitId)) ? proposal
  : edit(input, proposal, proposal.blocks.filter((b) => keep.has(b.pursuitId))));

// Pins the scheduler cannot take, said in plain words with the block's title and time (T6 grade S2).
const pad = (n) => String(n).padStart(2, '0');
const where = (b) => `${String(b.date).slice(5)} ${pad(b.slot)}:00`;
const pinIssue = (pins, byId) => (b, i) => {
  if (!validDate(b?.date) || !Number.isInteger(b?.slot)) return `A pinned block has no day or hour: undo the last move or remove it.`;
  if (!byId.has(b.pursuitId)) return `The block at ${where(b)} is for a pursuit no longer in your pursuits: remove it.`;
  const twin = pins.findIndex((x) => same(x, b));
  return twin < i ? `Two “${byId.get(b.pursuitId)}” blocks sit at ${where(b)}: move or remove one.` : null;
};
export const pinIssues = (pins, pursuits) => {
  const byId = new Map(pursuits.map((p) => [p.id, p.title]));
  return pins.map(pinIssue(pins, byId)).filter(Boolean);
};
