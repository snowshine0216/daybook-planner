// Manual editing of a proposed week (pure, D10). Every block the user moves, resizes or adds is pinned:
// regenerate keeps it, and violations it causes are the user's ("Add anyway"), never the model's.
import { clampHours } from './model.js';
import { windowsFor } from './availability.js';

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

export const moveBlock = (input, proposal, i, { date, slot }) => {
  const b = proposal.blocks[i];
  return edit(input, proposal, replaceAt(proposal.blocks, i, { ...strip(b), date, slot, hours: clampHours(b.hours, slot), pinned: true }));
};

export const resizeBlock = (input, proposal, i, hours) => {
  const b = proposal.blocks[i];
  return edit(input, proposal, replaceAt(proposal.blocks, i, { ...strip(b), hours: clampHours(hours, b.slot), pinned: true }));
};

export const addBlock = (input, proposal, b) => edit(input, proposal, [...proposal.blocks, { ...strip(b), hours: clampHours(b.hours, b.slot), pinned: true }]);

export const removeBlock = (input, proposal, i) => edit(input, proposal, proposal.blocks.filter((_, j) => j !== i));

// Free time. Templates become per-day (0 = Sunday) so editing a Wednesday changes Wednesdays only.
export const templateByDay = (t) => (t.byDay ? { ...t.byDay }
  : Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [0, 6].includes(d) ? t.weekend ?? [] : t.weekday ?? []])));

const hoursIn = (windows) => windows.flatMap(([a, b]) => Array.from({ length: b - a }, (_, i) => a + i));
const toWindows = (hours) => [...hours].sort((a, b) => a - b).reduce((acc, h) => {
  const last = acc.at(-1);
  return last && last[1] === h ? [...acc.slice(0, -1), [last[0], h + 1]] : [...acc, [h, h + 1]];
}, []);

export const toggleFreeHour = (windows, hour) => {
  const hours = new Set(hoursIn(windows));
  return toWindows(hours.has(hour) ? [...hours].filter((h) => h !== hour) : [...hours, hour]);
};

export const freeHoursOn = (input, date) => hoursIn(windowsFor(input, date));
