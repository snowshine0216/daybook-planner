// Schedule validator (pure, D1): every hard rule, checked by code before a plan reaches the user.
// Supports both legacy whole-hour blocks and 15-min / recurring pursuit blocks.
import { windowsFor, inWindows, lastDate } from './availability.js';
import { inputErrors } from './schedule-input.js';
import { greedySchedule } from './greedy.js';
import { formatMin, formatDuration } from './time.js';
import {
  blockStartMin, blockDurationMin, blockEndMin, blockShapeValid, blockSame, blockOverlaps,
  blockLabel, isRecurringPursuit, pursuitNeededMin, pursuitSessionLimits, shortMinutes,
} from './schedule-blocks.js';

const v = (code, message, extra = {}) => ({ code, message, ...extra });
const atMin = (date, min) => `${date}T${formatMin(min)}`;
const sumMin = (list) => list.reduce((a, b) => a + blockDurationMin(b), 0);
const fmtAmt = (min) => (min % 60 === 0 ? `${min / 60}h` : formatDuration(min));

export const shapeErrors = (p) => {
  if (!p || !Array.isArray(p.blocks)) return [v('shape', 'proposal must have a blocks list')];
  const bad = p.blocks.map((b, i) => [b, i]).filter(([b]) => !blockShapeValid(b)).map(([, i]) => v('shape', `block ${i} is malformed`));
  const un = p.unscheduled ?? [];
  return [...bad, ...(Array.isArray(un) && un.every((u) => typeof u?.pursuitId === 'string' && shortMinutes(u) !== null) ? [] : [v('shape', 'unscheduled is malformed')])];
};

const pinMask = (pins, blocks) => blocks.reduce((acc, b) => {
  const k = acc.left.findIndex((p) => blockSame(p, b));
  return k < 0 ? { ...acc, mask: [...acc.mask, false] } : { left: acc.left.filter((_, j) => j !== k), mask: [...acc.mask, true] };
}, { left: pins, mask: [] }).mask;

const perBlock = (code, test, message) => (c) => c.blocks.flatMap((b, i) => (test(c, b) ? [v(code, message(c, b), { block: b, pin: c.pinned[i] })] : []));

const unknownPursuit = perBlock('unknown_pursuit', (c, b) => !c.byId[b.pursuitId], (c, b) => `unknown pursuit in ${blockLabel(b)}`);
const unknownShort = (c) => c.unscheduled.filter((u) => !c.byId[u.pursuitId]).map((u) => v('unknown_pursuit', `unknown pursuit ${u.pursuitId} reported short`, { pin: false }));
const horizon = perBlock('horizon', (c, b) => b.date < c.input.start || b.date > lastDate(c.input), (c, b) => `${blockLabel(b)} is outside ${c.input.start}..${lastDate(c.input)}`);
const outside = perBlock('outside_availability', (c, b) => !inWindows(windowsFor(c.input, b.date), b), (c, b) => `${blockLabel(b)} is outside your free time`);
const deadline = perBlock('deadline', (c, b) => c.byId[b.pursuitId]?.deadline && b.date > c.byId[b.pursuitId].deadline, (c, b) => `${blockLabel(b)} is after the deadline ${c.byId[b.pursuitId].deadline}`);

const session = perBlock('session_length', (c, b) => {
  const p = c.byId[b.pursuitId];
  if (!p) return false;
  const [lo, hi] = pursuitSessionLimits(p);
  const d = blockDurationMin(b);
  return d < lo || d > hi;
}, (c, b) => `${blockLabel(b)} is outside the ${pursuitSessionLimits(c.byId[b.pursuitId]).map(fmtAmt).join('-')} session length`);

const overlap = (c) => c.blocks.flatMap((b, i) => [
  ...(c.input.busy ?? []).filter((e) => blockOverlaps(b, e)).map((e) => v('overlap', `${blockLabel(b)} overlaps busy "${e.title ?? 'event'}"`, { block: b, pin: c.pinned[i] })),
  ...c.blocks.slice(0, i).map((o, j) => [o, j]).filter(([o]) => blockOverlaps(b, o))
    .map(([o, j]) => v('overlap', `${blockLabel(b)} overlaps ${blockLabel(o)}`, { block: b, pin: c.pinned[i] && c.pinned[j] })),
]);

const dailyCap = (c) => [...new Set(c.blocks.map((b) => b.date))].sort().flatMap((date) => {
  const idx = c.blocks.map((_, i) => i).filter((i) => c.blocks[i].date === date);
  const mins = sumMin(idx.map((i) => c.blocks[i]));
  const used = Math.round((c.input.planned?.[date] ?? 0) * 60);
  const cap = c.input.dailyCapHours * 60;
  const text = `${date}: ${fmtAmt(mins)}${used ? ` + ${fmtAmt(used)} already planned` : ''} > ${c.input.dailyCapHours}h cap`;
  return mins + used > cap ? [v('daily_cap', text, { date, pin: idx.every((i) => c.pinned[i]) })] : [];
});

const prerequisite = (c) => c.input.pursuits.filter((p) => p.after).flatMap((p) => {
  const pre = c.blocks.map((b, i) => [b, i]).filter(([b]) => b.pursuitId === p.after);
  return c.blocks.map((b, i) => [b, i]).filter(([b]) => b.pursuitId === p.id).flatMap(([b, i]) => {
    const late = pre.filter(([o]) => atMin(o.date, blockEndMin(o)) > atMin(b.date, blockStartMin(b)));
    if (!late.length) return [];
    const end = late.map(([o]) => atMin(o.date, blockEndMin(o))).sort().at(-1);
    return [v('prerequisite', `${blockLabel(b)} starts before ${p.after} is finished (${end.replace('T', ' ')})`, { block: b, pin: c.pinned[i] && late.every(([, j]) => c.pinned[j]) })];
  });
});

const recurringDays = (c) => c.input.pursuits.filter(isRecurringPursuit).flatMap((p) => {
  const own = c.blocks.map((b, i) => [b, i]).filter(([b]) => b.pursuitId === p.id);
  const allowed = new Set(p.cadence === 'weekly' ? (p.allowedDates ?? []) : (p.requiredDates ?? []));
  const seen = new Set();
  return own.flatMap(([b, i]) => {
    const out = [];
    if (!allowed.has(b.date)) out.push(v('recurring_date', `${blockLabel(b)} is not a scheduled day for ${p.id}`, { block: b, pin: c.pinned[i] }));
    if (seen.has(b.date)) out.push(v('recurring_duplicate', `${p.id} has more than one session on ${b.date}`, { block: b, pin: c.pinned[i] }));
    seen.add(b.date);
    return out;
  });
});

const effort = (c) => c.input.pursuits.flatMap((p) => {
  const own = c.blocks.map((b, i) => [b, i]).filter(([b]) => b.pursuitId === p.id);
  const placed = sumMin(own.map(([b]) => b));
  const needed = pursuitNeededMin(p);
  const reported = c.unscheduled.filter((u) => u.pursuitId === p.id).reduce((a, u) => a + shortMinutes(u), 0);
  if (placed > needed) return [v('overscheduled', `${p.id}: ${fmtAmt(placed)} placed > ${fmtAmt(needed)} needed`, { pursuitId: p.id, pin: own.every(([, i]) => c.pinned[i]) })];
  return placed + reported === needed ? []
    : [v('effort_unaccounted', `${p.id}: ${fmtAmt(placed)} placed + ${fmtAmt(reported)} reported short ≠ ${fmtAmt(needed)}`, { pursuitId: p.id })];
});

const pinsKept = (c) => c.input.pins.filter((p) => !c.blocks.some((b) => blockSame(p, b)))
  .map((p) => v('pin_moved', `pinned ${blockLabel(p)} was moved or dropped`, { block: p }));

const useful = (input, blocks) => input.pursuits.map((p) => Math.min(pursuitNeededMin(p), sumMin(blocks.filter((b) => b.pursuitId === p.id))));
const total = (list) => list.reduce((a, n) => a + n, 0);

const gaveUp = (c) => {
  const mine = useful(c.input, c.blocks);
  if (total(mine) >= total(c.input.pursuits.map(pursuitNeededMin))) return [];
  const best = useful(c.input, greedySchedule(c.input).blocks);
  if (total(best) <= total(mine)) return [];
  const pursuits = c.input.pursuits.map((p, i) => ({ pursuitId: p.id, placed: mine[i] / 60, fits: best[i] / 60 })).filter((x) => x.fits > x.placed);
  const detail = pursuits.map((x) => `${x.pursuitId} ${fmtAmt(x.placed * 60)} of ${fmtAmt(x.fits * 60)}`).join(', ');
  return [v('gave_up', `${fmtAmt(total(mine))} placed, but ${fmtAmt(total(best))} fit (${detail})`, { pursuits })];
};

const RULES = [unknownPursuit, unknownShort, horizon, outside, overlap, dailyCap, deadline, session, prerequisite, recurringDays, effort, pinsKept, gaveUp];

export const validateSchedule = (input, proposal, pins = input?.pins ?? []) => {
  const bad = inputErrors({ ...input, pins });
  if (bad.length) return bad;
  const shape = shapeErrors(proposal);
  if (shape.length) return shape;
  const { blocks } = proposal;
  const c = { input: { ...input, pins }, blocks, unscheduled: proposal.unscheduled ?? [], pinned: pinMask(pins, blocks),
    byId: Object.assign(Object.create(null), Object.fromEntries(input.pursuits.map((p) => [p.id, p]))) };
  return RULES.flatMap((rule) => rule(c));
};

export const llmViolations = (violations) => violations.filter((x) => !x.pin && x.code !== 'input');

const effortText = (input, proposal) => {
  const need = input.pursuits.reduce((a, p) => a + pursuitNeededMin(p), 0);
  const placed = sumMin(proposal.blocks ?? []);
  const short = (proposal.unscheduled ?? []).reduce((a, u) => a + (shortMinutes(u) ?? 0), 0);
  const unit = need % 60 === 0 && placed % 60 === 0 ? `${placed / 60}/${need / 60} hours` : `${fmtAmt(placed)} / ${fmtAmt(need)}`;
  return `${unit} placed${short ? `, ${fmtAmt(short)} reported as not fitting` : ''}`;
};

const GROUPS = [
  ['input', ['input'], () => 'Settings, free time and pursuits are valid'],
  ['busy', ['overlap'], (i) => `No overlap with ${(i.busy ?? []).length} busy event(s) or other blocks`],
  ['free', ['outside_availability', 'horizon'], () => 'All blocks are inside your free time'],
  ['cap', ['daily_cap', 'session_length'], (i) => `At most ${i.dailyCapHours}h a day${Object.keys(i.planned ?? {}).length ? ' (including hours already planned)' : ''}; sessions within their limits`],
  ['deadline', ['deadline', 'recurring_date', 'recurring_duplicate'], () => 'Every block is before its deadline and on its scheduled days'],
  ['effort', ['shape', 'unknown_pursuit', 'effort_unaccounted', 'overscheduled', 'gave_up'], (i, p) => effortText(i, p)],
  ['order', ['prerequisite'], () => 'Prerequisites come first'],
  ['pins', ['pin_moved'], (i) => ((i.pins ?? []).length ? `${i.pins.length} pinned block(s) kept` : 'No pinned blocks')],
];

export const checkSummary = (input, proposal, violations) => GROUPS.map(([id, codes, okText]) => {
  const hits = violations.filter((x) => codes.includes(x.code));
  return { id, ok: hits.length === 0, yours: hits.length > 0 && hits.every((x) => x.pin), text: hits.length ? hits.map((x) => x.message).join('; ') : okText(input, proposal) };
});
