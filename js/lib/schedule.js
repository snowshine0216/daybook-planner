// Schedule validator (pure, D1): every hard rule, checked by code before a plan reaches the user.
// Input: {start, days, availability, overrides?, dailyCapHours, planned?: {date: hours}, busy[], pursuits[], pins[]?}
// Proposal: {blocks: [{pursuitId, date, slot, hours}], unscheduled?: [{pursuitId, hours, reason}]}
import { windowsFor, inWindows, lastDate } from './availability.js';
import { inputErrors, validDate } from './schedule-input.js';
import { greedySchedule } from './greedy.js';

const pad = (n) => String(n).padStart(2, '0');
const v = (code, message, extra = {}) => ({ code, message, ...extra });
const same = (a, b) => a.pursuitId === b.pursuitId && a.date === b.date && a.slot === b.slot && a.hours === b.hours;
const label = (b) => `${b.pursuitId} ${b.date} ${pad(b.slot)}:00+${b.hours}h`;
const at = (date, hour) => `${date}T${pad(hour)}`;
const overlaps = (a, b) => a.date === b.date && a.slot < b.slot + b.hours && b.slot < a.slot + a.hours;
const sum = (list) => list.reduce((a, b) => a + b.hours, 0);

const blockShapeOk = (b) => typeof b?.pursuitId === 'string' && validDate(b.date) && Number.isInteger(b.slot)
  && Number.isInteger(b.hours) && b.slot >= 0 && b.hours >= 1 && b.slot + b.hours <= 24;
const shortOk = (u) => typeof u?.pursuitId === 'string' && Number.isInteger(u.hours) && u.hours >= 0;

export const shapeErrors = (p) => {
  if (!p || !Array.isArray(p.blocks)) return [v('shape', 'proposal must have a blocks list')];
  const bad = p.blocks.map((b, i) => [b, i]).filter(([b]) => !blockShapeOk(b)).map(([, i]) => v('shape', `block ${i} is malformed`));
  const un = p.unscheduled ?? [];
  return [...bad, ...(Array.isArray(un) && un.every(shortOk) ? [] : [v('shape', 'unscheduled is malformed')])];
};

// Each pin covers at most one block: a second copy of a pinned block is the LLM's, not the user's.
const pinMask = (pins, blocks) => blocks.reduce((acc, b) => {
  const k = acc.left.findIndex((p) => same(p, b));
  return k < 0 ? { ...acc, mask: [...acc.mask, false] } : { left: acc.left.filter((_, j) => j !== k), mask: [...acc.mask, true] };
}, { left: pins, mask: [] }).mask;

const perBlock = (code, test, message) => (c) => c.blocks.flatMap((b, i) => (test(c, b) ? [v(code, message(c, b), { block: b, pin: c.pinned[i] })] : []));

const unknownPursuit = perBlock('unknown_pursuit', (c, b) => !c.byId[b.pursuitId], (c, b) => `unknown pursuit in ${label(b)}`);
const unknownShort = (c) => c.unscheduled.filter((u) => !c.byId[u.pursuitId]).map((u) => v('unknown_pursuit', `unknown pursuit ${u.pursuitId} reported short`, { pin: false }));
const horizon = perBlock('horizon', (c, b) => b.date < c.input.start || b.date > lastDate(c.input), (c, b) => `${label(b)} is outside ${c.input.start}..${lastDate(c.input)}`);
const outside = perBlock('outside_availability', (c, b) => !inWindows(windowsFor(c.input, b.date), b), (c, b) => `${label(b)} is outside your free time`);
const deadline = perBlock('deadline', (c, b) => c.byId[b.pursuitId] && b.date > c.byId[b.pursuitId].deadline, (c, b) => `${label(b)} is after the deadline ${c.byId[b.pursuitId].deadline}`);
const limits = (p) => [p.minSession ?? 1, p.maxSession ?? 12];
const session = perBlock('session_length', (c, b) => c.byId[b.pursuitId] && (b.hours < limits(c.byId[b.pursuitId])[0] || b.hours > limits(c.byId[b.pursuitId])[1]),
  (c, b) => `${label(b)} is outside the ${limits(c.byId[b.pursuitId]).join('-')}h session length`);

const overlap = (c) => c.blocks.flatMap((b, i) => [
  ...(c.input.busy ?? []).filter((e) => overlaps(b, e)).map((e) => v('overlap', `${label(b)} overlaps busy "${e.title ?? 'event'}"`, { block: b, pin: c.pinned[i] })),
  ...c.blocks.slice(0, i).map((o, j) => [o, j]).filter(([o]) => overlaps(b, o))
    .map(([o, j]) => v('overlap', `${label(b)} overlaps ${label(o)}`, { block: b, pin: c.pinned[i] && c.pinned[j] })),
]);

// Hours already planned for pursuits that day (open linked blocks, T5 grade B1) count toward the cap.
const dailyCap = (c) => [...new Set(c.blocks.map((b) => b.date))].sort().flatMap((date) => {
  const idx = c.blocks.map((b, i) => i).filter((i) => c.blocks[i].date === date);
  const h = sum(idx.map((i) => c.blocks[i]));
  const used = c.input.planned?.[date] ?? 0;
  const text = `${date}: ${h}h${used ? ` + ${used}h already planned` : ''} > ${c.input.dailyCapHours}h cap`;
  return h + used > c.input.dailyCapHours ? [v('daily_cap', text, { date, pin: idx.every((i) => c.pinned[i]) })] : [];
});

// Pin-caused only when the dependent block and every prerequisite block it collides with are pinned.
const prerequisite = (c) => c.input.pursuits.filter((p) => p.after).flatMap((p) => {
  const pre = c.blocks.map((b, i) => [b, i]).filter(([b]) => b.pursuitId === p.after);
  return c.blocks.map((b, i) => [b, i]).filter(([b]) => b.pursuitId === p.id).flatMap(([b, i]) => {
    const late = pre.filter(([o]) => at(o.date, o.slot + o.hours) > at(b.date, b.slot));
    if (!late.length) return [];
    const end = late.map(([o]) => at(o.date, o.slot + o.hours)).sort().at(-1);
    return [v('prerequisite', `${label(b)} starts before ${p.after} is finished (${end.replace('T', ' ')}:00)`, { block: b, pin: c.pinned[i] && late.every(([, j]) => c.pinned[j]) })];
  });
});

const effort = (c) => c.input.pursuits.flatMap((p) => {
  const own = c.blocks.map((b, i) => [b, i]).filter(([b]) => b.pursuitId === p.id);
  const placed = sum(own.map(([b]) => b));
  const reported = c.unscheduled.filter((u) => u.pursuitId === p.id).reduce((a, u) => a + u.hours, 0);
  if (placed > p.effortHours) return [v('overscheduled', `${p.id}: ${placed}h placed > ${p.effortHours}h needed`, { pursuitId: p.id, pin: own.every(([, i]) => c.pinned[i]) })];
  return placed + reported === p.effortHours ? []
    : [v('effort_unaccounted', `${p.id}: ${placed}h placed + ${reported}h reported short ≠ ${p.effortHours}h`, { pursuitId: p.id })];
});

const pinsKept = (c) => c.input.pins.filter((p) => !c.blocks.some((b) => same(p, b)))
  .map((p) => v('pin_moved', `pinned ${label(p)} was moved or dropped`, { block: p }));

const useful = (input, blocks) => input.pursuits.map((p) => Math.min(p.effortHours, sum(blocks.filter((b) => b.pursuitId === p.id))));
const total = (list) => list.reduce((a, n) => a + n, 0);

// "No giving up on a feasible plan": the rule-based scheduler is a witness that more hours fit. Names the pursuits short.
const gaveUp = (c) => {
  const mine = useful(c.input, c.blocks);
  if (total(mine) >= total(c.input.pursuits.map((p) => p.effortHours))) return [];
  const best = useful(c.input, greedySchedule(c.input).blocks);
  if (total(best) <= total(mine)) return [];
  const pursuits = c.input.pursuits.map((p, i) => ({ pursuitId: p.id, placed: mine[i], fits: best[i] })).filter((x) => x.fits > x.placed);
  const detail = pursuits.map((x) => `${x.pursuitId} ${x.placed}h of ${x.fits}h`).join(', ');
  return [v('gave_up', `${total(mine)}h placed, but ${total(best)}h fit (${detail})`, { pursuits })];
};

const RULES = [unknownPursuit, unknownShort, horizon, outside, overlap, dailyCap, deadline, session, prerequisite, effort, pinsKept, gaveUp];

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

// Violations that are the LLM's fault (not caused only by the user's pinned blocks).
// Input errors are the user's or the app's (fix the settings, not the plan), so they never trigger a repair.
export const llmViolations = (violations) => violations.filter((x) => !x.pin && x.code !== 'input');

const GROUPS = [
  ['input', ['input'], () => 'Settings, free time and pursuits are valid'],
  ['busy', ['overlap'], (i) => `No overlap with ${(i.busy ?? []).length} busy event(s) or other blocks`],
  ['free', ['outside_availability', 'horizon'], () => 'All blocks are inside your free time'],
  ['cap', ['daily_cap', 'session_length'], (i) => `At most ${i.dailyCapHours}h a day${Object.keys(i.planned ?? {}).length ? ' (including hours already planned)' : ''}; sessions within their limits`],
  ['deadline', ['deadline'], () => 'Every block is before its deadline'],
  ['effort', ['shape', 'unknown_pursuit', 'effort_unaccounted', 'overscheduled', 'gave_up'], (i, p) => effortText(i, p)],
  ['order', ['prerequisite'], () => 'Prerequisites come first'],
  ['pins', ['pin_moved'], (i) => ((i.pins ?? []).length ? `${i.pins.length} pinned block(s) kept` : 'No pinned blocks')],
];

const effortText = (input, proposal) => {
  const total = input.pursuits.reduce((a, p) => a + p.effortHours, 0);
  const placed = sum(proposal.blocks ?? []);
  const short = (proposal.unscheduled ?? []).reduce((a, u) => a + (Number(u.hours) || 0), 0);
  return `${placed}/${total} hours placed${short ? `, ${short}h reported as not fitting` : ''}`;
};

export const checkSummary = (input, proposal, violations) => GROUPS.map(([id, codes, okText]) => {
  const hits = violations.filter((x) => codes.includes(x.code));
  // yours: every hit comes from the user's own pinned blocks (shown as "from your edit", allowed via "Add anyway").
  return { id, ok: hits.length === 0, yours: hits.length > 0 && hits.every((x) => x.pin), text: hits.length ? hits.map((x) => x.message).join('; ') : okText(input, proposal) };
});
