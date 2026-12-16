// Manual editing of a proposed week (pure, D10). Every block the user moves, resizes or adds is pinned:
// regenerate keeps it, and violations it causes are the user's ("Add anyway"), never the model's.
import { clampHours } from './model.js';
import { validateSchedule } from './schedule.js';
import { validDate } from './schedule-input.js';
import { formatMin, minToHours, clampDurationMin, SNAP_MIN } from './time.js';
import { blockStartMin, blockDurationMin, blockSame, pursuitNeededMin, isRecurringPursuit, shortMinutes, formatBlockOut } from './schedule-blocks.js';

const isMinuteBlock = (b) => b.startMin !== undefined || b.durationMin !== undefined || b.start !== undefined || b.minutes !== undefined;
const strip = (b) => (isMinuteBlock(b)
  ? formatBlockOut(b.pursuitId, b.date, blockStartMin(b), blockDurationMin(b), false)
  : { pursuitId: b.pursuitId, date: b.date, slot: b.slot, hours: b.hours });
export const pinsOf = (proposal) => proposal.blocks.filter((b) => b.pinned).map(strip);

const placedMin = (blocks, id) => blocks.filter((b) => b.pursuitId === id).reduce((a, b) => a + blockDurationMin(b), 0);

const shortRow = (p, shortM, previous) => {
  const prev = previous.find((u) => u.pursuitId === p.id && shortMinutes(u) === shortM);
  const reason = prev?.reason ?? 'left out by you';
  return shortM % 60 === 0 && !isRecurringPursuit(p)
    ? { pursuitId: p.id, hours: shortM / 60, reason }
    : { pursuitId: p.id, hours: minToHours(shortM), minutes: shortM, reason };
};

const reaccount = (input, blocks, previous = []) => ({
  blocks,
  unscheduled: input.pursuits.map((p) => ({ p, shortM: Math.max(0, pursuitNeededMin(p) - placedMin(blocks, p.id)) }))
    .filter((x) => x.shortM > 0).map(({ p, shortM }) => shortRow(p, shortM, previous)),
});

const edit = (input, proposal, blocks) => ({ ...proposal, ...reaccount(input, blocks, proposal.unscheduled ?? []) });
const replaceAt = (blocks, i, b) => blocks.map((x, j) => (j === i ? b : x));

export const moveBlock = (input, proposal, i, { date, slot, startMin }) => {
  const b = proposal.blocks[i];
  const nextMin = Number.isInteger(startMin) ? startMin : Number.isInteger(slot) ? slot * 60 : null;
  if (!b || !validDate(date) || nextMin === null || (b.date === date && blockStartMin(b) === nextMin)) return proposal;
  const legacy = !isMinuteBlock(b) && nextMin % 60 === 0;
  const dur = legacy ? clampHours(b.hours, nextMin / 60) * 60 : clampDurationMin(blockDurationMin(b), nextMin);
  return edit(input, proposal, replaceAt(proposal.blocks, i, { ...formatBlockOut(b.pursuitId, date, nextMin, dur, legacy), pinned: true }));
};

export const resizeBlock = (input, proposal, i, hoursOrMin, isMinutes = false) => {
  const b = proposal.blocks[i];
  if (!b) return proposal;
  const sMin = blockStartMin(b);
  const legacy = !isMinutes && !isMinuteBlock(b);
  const nextMin = legacy ? clampHours(hoursOrMin, b.slot) * 60 : Math.max(SNAP_MIN, clampDurationMin(isMinutes ? hoursOrMin : Math.round(hoursOrMin * 60), sMin));
  if (nextMin === blockDurationMin(b)) return proposal;
  return edit(input, proposal, replaceAt(proposal.blocks, i, { ...formatBlockOut(b.pursuitId, b.date, sMin, nextMin, legacy), pinned: true }));
};

export const addBlock = (input, proposal, b) => {
  const sMin = blockStartMin(b);
  const legacy = !isMinuteBlock(b);
  const dur = legacy ? clampHours(b.hours, b.slot) * 60 : clampDurationMin(blockDurationMin(b), sMin);
  return edit(input, proposal, [...proposal.blocks, { ...formatBlockOut(b.pursuitId, b.date, sMin, dur, legacy), pinned: true }]);
};

export const removeBlock = (input, proposal, i) => edit(input, proposal, proposal.blocks.filter((_, j) => j !== i));

export const markPins = (proposal, pins) => ({ ...proposal, blocks: proposal.blocks.reduce((acc, b) => {
  const k = acc.left.findIndex((p) => blockSame(p, b));
  return k < 0 ? { ...acc, out: [...acc.out, b] } : { left: acc.left.filter((_, j) => j !== k), out: [...acc.out, { ...b, pinned: true }] };
}, { left: pins, out: [] }).out });

const checked = (input, proposal) => validateSchedule(input, proposal, pinsOf(proposal));
export const revalidate = (a, input) => ({ ...a, input, result: { ...a.result, violations: checked(input, a.result.proposal) } });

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

export const dropPursuits = (input, proposal, keep) => (proposal.blocks.every((b) => keep.has(b.pursuitId)) ? proposal
  : edit(input, proposal, proposal.blocks.filter((b) => keep.has(b.pursuitId))));

const where = (b) => `${String(b.date).slice(5)} ${formatMin(blockStartMin(b) ?? 0)}`;
const pinIssue = (pins, byId) => (b, i) => {
  if (!validDate(b?.date) || blockStartMin(b) === null) return 'A pinned block has no day or hour: undo the last move or remove it.';
  if (!byId.has(b.pursuitId)) return `The block at ${where(b)} is for a pursuit no longer in your pursuits: remove it.`;
  const twin = pins.findIndex((x) => blockSame(x, b));
  return twin < i ? `Two “${byId.get(b.pursuitId)}” blocks sit at ${where(b)}: move or remove one.` : null;
};
export const pinIssues = (pins, pursuits) => {
  const byId = new Map(pursuits.map((p) => [p.id, p.title]));
  return pins.map(pinIssue(pins, byId)).filter(Boolean);
};
