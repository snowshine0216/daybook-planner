// Schedule validator (pure, D1): every hard rule, checked by code before a plan reaches the user.
// Input: {start, days, availability, overrides?, dailyCapHours, busy[], pursuits[], pins[]?}
// Proposal: {blocks: [{pursuitId, date, slot, hours}], unscheduled?: [{pursuitId, hours, reason}]}
import { windowsFor, hoursOf, inWindows, lastDate } from './availability.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n) => String(n).padStart(2, '0');
const v = (code, message, extra = {}) => ({ code, message, ...extra });
const same = (a, b) => a.pursuitId === b.pursuitId && a.date === b.date && a.slot === b.slot && a.hours === b.hours;
const isPin = (input, b) => (input.pins ?? []).some((p) => same(p, b));
const label = (b) => `${b.pursuitId} ${b.date} ${pad(b.slot)}:00+${b.hours}h`;
const at = (date, hour) => `${date}T${pad(hour)}`;
const overlaps = (a, b) => a.date === b.date && a.slot < b.slot + b.hours && b.slot < a.slot + a.hours;
const sum = (list) => list.reduce((a, b) => a + b.hours, 0);

const blockShapeOk = (b) => typeof b?.pursuitId === 'string' && DATE_RE.test(b.date ?? '') && Number.isInteger(b.slot)
  && Number.isInteger(b.hours) && b.slot >= 0 && b.hours >= 1 && b.slot + b.hours <= 24;

export const shapeErrors = (p) => {
  if (!p || !Array.isArray(p.blocks)) return [v('shape', 'proposal must have a blocks list')];
  const bad = p.blocks.map((b, i) => [b, i]).filter(([b]) => !blockShapeOk(b)).map(([, i]) => v('shape', `block ${i} is malformed`));
  const un = p.unscheduled ?? [];
  const badUn = Array.isArray(un) && un.every((u) => typeof u?.pursuitId === 'string' && Number(u.hours) >= 0) ? [] : [v('shape', 'unscheduled is malformed')];
  return [...bad, ...badUn];
};

const perBlock = (code, test, message) => (input, blocks, byId) => blocks
  .filter((b) => test(input, b, byId))
  .map((b) => v(code, message(input, b, byId), { block: b, pin: isPin(input, b) }));

const unknownPursuit = perBlock('unknown_pursuit', (i, b, byId) => !byId[b.pursuitId], (i, b) => `unknown pursuit in ${label(b)}`);
const horizon = perBlock('horizon', (i, b) => b.date < i.start || b.date > lastDate(i), (i, b) => `${label(b)} is outside ${i.start}..${lastDate(i)}`);
const outside = perBlock('outside_availability', (i, b) => !inWindows(windowsFor(i, b.date), b), (i, b) => `${label(b)} is outside your free time`);
const deadline = perBlock('deadline', (i, b, byId) => byId[b.pursuitId] && b.date > byId[b.pursuitId].deadline, (i, b, byId) => `${label(b)} is after the deadline ${byId[b.pursuitId].deadline}`);
const session = perBlock('session_length', (i, b, byId) => byId[b.pursuitId] && (b.hours < (byId[b.pursuitId].minSession ?? 1) || b.hours > (byId[b.pursuitId].maxSession ?? 12)),
  (i, b, byId) => `${label(b)} is outside the ${byId[b.pursuitId].minSession ?? 1}-${byId[b.pursuitId].maxSession ?? 12}h session length`);

const overlap = (input, blocks) => blocks.flatMap((b, i) => [
  ...(input.busy ?? []).filter((e) => overlaps(b, e)).map((e) => v('overlap', `${label(b)} overlaps busy "${e.title ?? 'event'}"`, { block: b, pin: isPin(input, b) })),
  ...blocks.slice(0, i).filter((o) => overlaps(b, o)).map((o) => v('overlap', `${label(b)} overlaps ${label(o)}`, { block: b, pin: isPin(input, b) && isPin(input, o) })),
]);

const dailyCap = (input, blocks) => [...new Set(blocks.map((b) => b.date))].sort().flatMap((date) => {
  const day = blocks.filter((b) => b.date === date);
  const h = sum(day);
  return h > input.dailyCapHours ? [v('daily_cap', `${date}: ${h}h > ${input.dailyCapHours}h cap`, { date, pin: day.every((b) => isPin(input, b)) })] : [];
});

const endOf = (blocks) => blocks.map((b) => at(b.date, b.slot + b.hours)).sort().at(-1);
const prerequisite = (input, blocks) => input.pursuits.filter((p) => p.after).flatMap((p) => {
  const end = endOf(blocks.filter((b) => b.pursuitId === p.after));
  return blocks.filter((b) => b.pursuitId === p.id && end && at(b.date, b.slot) < end)
    .map((b) => v('prerequisite', `${label(b)} starts before ${p.after} is finished (${end.replace('T', ' ')}:00)`, { block: b, pin: isPin(input, b) }));
});

const effort = (input, blocks, unscheduled) => input.pursuits.flatMap((p) => {
  const placed = sum(blocks.filter((b) => b.pursuitId === p.id));
  const reported = unscheduled.filter((u) => u.pursuitId === p.id).reduce((a, u) => a + Number(u.hours), 0);
  if (placed > p.effortHours) return [v('overscheduled', `${p.id}: ${placed}h placed > ${p.effortHours}h needed`, { pursuitId: p.id })];
  return placed + reported === p.effortHours ? []
    : [v('effort_unaccounted', `${p.id}: ${placed}h placed + ${reported}h reported short ≠ ${p.effortHours}h`, { pursuitId: p.id })];
});

const pinsKept = (input, blocks) => (input.pins ?? []).filter((p) => !blocks.some((b) => same(p, b)))
  .map((p) => v('pin_moved', `pinned ${label(p)} was moved or dropped`, { block: p }));

export const validateSchedule = (input, proposal) => {
  const shape = shapeErrors(proposal);
  if (shape.length) return shape;
  const { blocks } = proposal;
  const byId = Object.fromEntries(input.pursuits.map((p) => [p.id, p]));
  return [
    ...unknownPursuit(input, blocks, byId), ...horizon(input, blocks, byId), ...outside(input, blocks, byId),
    ...overlap(input, blocks), ...dailyCap(input, blocks), ...deadline(input, blocks, byId), ...session(input, blocks, byId),
    ...prerequisite(input, blocks), ...effort(input, blocks, proposal.unscheduled ?? []), ...pinsKept(input, blocks),
  ];
};

// Violations that are the LLM's fault (not caused only by the user's pinned blocks).
export const llmViolations = (violations) => violations.filter((x) => !x.pin);

const GROUPS = [
  ['busy', ['overlap'], (i) => `No overlap with ${(i.busy ?? []).length} busy event(s) or other blocks`],
  ['free', ['outside_availability', 'horizon'], () => 'All blocks are inside your free time'],
  ['cap', ['daily_cap', 'session_length'], (i) => `At most ${i.dailyCapHours}h a day; sessions within their limits`],
  ['deadline', ['deadline'], () => 'Every block is before its deadline'],
  ['effort', ['shape', 'unknown_pursuit', 'effort_unaccounted', 'overscheduled'], (i, p) => effortText(i, p)],
  ['order', ['prerequisite'], () => 'Prerequisites come first'],
  ['pins', ['pin_moved'], (i) => ((i.pins ?? []).length ? `${i.pins.length} pinned block(s) kept` : 'No pinned blocks')],
];

const effortText = (input, proposal) => {
  const total = input.pursuits.reduce((a, p) => a + p.effortHours, 0);
  const placed = sum(proposal.blocks ?? []);
  const short = (proposal.unscheduled ?? []).reduce((a, u) => a + Number(u.hours), 0);
  return `${placed}/${total} hours placed${short ? `, ${short}h reported as not fitting` : ''}`;
};

export const checkSummary = (input, proposal, violations) => GROUPS.map(([id, codes, okText]) => {
  const hits = violations.filter((x) => codes.includes(x.code));
  return { id, ok: hits.length === 0, text: hits.length ? hits.map((x) => x.message).join('; ') : okText(input, proposal) };
});
