// Coach proposals (T12, SPEC D2): the LLM never writes. It proposes typed ops; code checks them against the schema, the
// existing ids and the day rules, and the user applies them with one click (undoable). There is no delete op.
import { newItem, moveItem, toggleDone, deferItem, normalizeCategory, DAY_HOURS, MAX_HOURS } from './model.js';
import { parseClock, formatMin, isTimedItem, itemStartMin, itemDurationMin, itemEndMin, minToHours, DAY_MINUTES, MIN_DURATION, MAX_DURATION } from './time.js';

export const OPS = Object.freeze(['add', 'move', 'schedule', 'done', 'defer']);
const DELETE_LIKE = /^(delete|remove|clear|drop|destroy|erase)$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const timed = (i) => Boolean(i.date) && isTimedItem(i);

const parseStartMin = (o) => {
  if (o.startMin !== undefined && o.startMin !== null) return Number.isInteger(o.startMin) ? o.startMin : NaN;
  if (typeof o.time === 'string' && o.time.trim()) return parseClock(o.time) ?? NaN;
  if (o.slot === null || o.slot === undefined) return null;
  return Number.isInteger(o.slot) ? o.slot * 60 : NaN;
};

const parseDurationMin = (o) => {
  if (o.durationMin !== undefined && o.durationMin !== null) return Number.isInteger(o.durationMin) ? o.durationMin : NaN;
  if (o.hours === undefined || o.hours === null) return 60;
  const h = Number(o.hours);
  return Number.isFinite(h) && h > 0 ? Math.round(h * 60) : NaN;
};

const boundsOf = (clock) => ({
  from: (clock.displayHours?.from ?? DAY_HOURS.from) * 60,
  to: (clock.displayHours?.to ?? DAY_HOURS.to) * 60,
});

// clock = { today, nowHour?, nowMin?, displayHours? }: today, a time already started counts as past (T12 grade D3).
const placeErrors = (o, clock, label) => {
  const { today, nowHour, nowMin } = clock;
  if (o.date === null && o.startMin === null && label === 'add') return [];
  if (!DATE_RE.test(str(o.date))) return [`${label}: date must be YYYY-MM-DD`];
  if (o.date < today) return [`${label}: ${o.date} is in the past`];
  if (o.startMin === null) return [];
  const { from, to } = boundsOf(clock);
  if (!(Number.isInteger(o.startMin) && o.startMin >= from && o.startMin <= to && o.startMin < DAY_MINUTES)) {
    return [`${label}: the hour must be between ${formatMin(from)} and ${formatMin(to)}`];
  }
  const cutoff = Number.isInteger(nowMin) ? nowMin : Number.isInteger(nowHour) ? (nowHour + 1) * 60 - 1 : null;
  return o.date === today && cutoff !== null && o.startMin <= cutoff ? [`${label}: ${formatMin(o.startMin)} today has passed`] : [];
};

const cleanPlace = (o) => {
  const startMin = o.date ? parseStartMin(o) : null;
  return { slot: Number.isInteger(startMin) ? Math.floor(startMin / 60) : null, startMin };
};

const CLEAN = {
  add: (o) => {
    const dur = parseDurationMin(o);
    return { op: 'add', title: str(o.title).slice(0, 200), date: o.date ?? null, ...cleanPlace(o),
      durationMin: dur, hours: Number.isInteger(dur) ? minToHours(dur) : NaN, category: normalizeCategory(o.category), pursuitId: str(o.pursuitId) || null };
  },
  move: (o) => ({ op: 'move', id: str(o.id), date: o.date, ...cleanPlace(o) }),
  schedule: (o) => ({ op: 'schedule', id: str(o.id), date: o.date, ...cleanPlace(o) }),
  done: (o) => ({ op: 'done', id: str(o.id) }),
  defer: (o) => ({ op: 'defer', id: str(o.id), reason: str(o.reason).slice(0, 200), toDate: o.toDate }),
};

const addErrors = (o, data, clock) => [
  ...(o.title ? [] : ['add: a title is needed']),
  ...(Number.isInteger(o.durationMin) && o.durationMin >= MIN_DURATION && o.durationMin <= MAX_DURATION ? []
    : [`add: hours must be between ${MIN_DURATION}m and ${MAX_HOURS}h`]),
  ...(o.pursuitId && !data.pursuits.some((p) => p.id === o.pursuitId) ? [`add: unknown pursuit ${o.pursuitId}`] : []),
  ...placeErrors(o, clock, 'add'),
];

const itemErrors = (o, data, clock) => {
  const it = data.items.find((i) => i.id === o.id);
  if (!it) return [`${o.op}: unknown task ${o.id || '(no id)'}`];
  if (it.status === 'done') return [`${o.op}: “${it.title}” is already done`];
  if (it.pinned && o.op !== 'done') return [`${o.op}: “${it.title}” is pinned (you placed it), so the coach does not move it`];
  if (o.op === 'schedule' && it.date) return [`schedule: “${it.title}” is not in the inbox: use move`];
  if (o.op === 'move' && !it.date) return [`move: “${it.title}” is in the inbox: use schedule`];
  if (o.op === 'defer') return deferErrors(o, it, clock.today);
  return o.op === 'done' ? [] : placeErrors(o, clock, o.op);
};

const deferErrors = (o, it, today) => [
  ...(o.reason ? [] : ['defer: a reason is needed']),
  ...(DATE_RE.test(str(o.toDate)) ? [] : ['defer: toDate must be YYYY-MM-DD']),
  ...(DATE_RE.test(str(o.toDate)) && (o.toDate <= (it.date ?? '') || o.toDate < today) ? [`defer: “${it.title}” must go to a later day`] : []),
];

const opErrors = (o, data, clock) => (o.op === 'add' ? addErrors(o, data, clock) : itemErrors(o, data, clock));

const shapeErrors = (raw) => {
  if (!Array.isArray(raw?.ops)) return ['ops must be a list'];
  if (!raw.ops.length) return ['no changes proposed'];
  const bad = raw.ops.map((o) => str(o?.op)).find((op) => !OPS.includes(op));
  if (bad === undefined) return [];
  return [DELETE_LIKE.test(bad) ? `${bad.toLowerCase() === 'delete' ? 'delete' : `${bad} (a delete)`} is never allowed: the coach can only add, move, schedule, mark done or defer` : `unknown op ${bad || '(none)'}: not allowed`];
};

const twiceErrors = (ops) => {
  const ids = ops.filter((o) => o.id).map((o) => o.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  return dup ? [`task ${dup} is changed twice`] : [];
};

const overlaps = (items, touched) => touched.flatMap((a) => items
  .filter((b) => b.id !== a.id && b.status !== 'done' && timed(b) && b.date === a.date
    && itemStartMin(a) < itemEndMin(b) && itemStartMin(b) < itemEndMin(a))
  .map((b) => `overlap: “${a.title}” and “${b.title}” on ${a.date} at ${formatMin(Math.max(itemStartMin(a), itemStartMin(b)))}`));

export const validateProposal = (raw, data, clock) => {
  const shape = shapeErrors(raw);
  if (shape.length) return { ok: false, ops: [], errors: shape };
  const ops = raw.ops.map((o) => CLEAN[str(o.op)](o));
  const errors = [...ops.flatMap((o) => opErrors(o, data, clock)), ...twiceErrors(ops)];
  if (errors.length) return { ok: false, ops, errors };
  const { writes } = applyProposal(ops, data.items, '', (n) => `new-${n}`);
  const after = [...data.items.filter((i) => !writes.some((w) => w.id === i.id)), ...writes];
  const clash = [...new Set(overlaps(after, writes.filter((w) => w.status !== 'done' && timed(w))))].slice(0, 1);
  return { ok: clash.length === 0, ops, errors: clash };
};

const applyOne = (o, it, now) => ({
  move: () => moveItem(it, o, now),
  schedule: () => moveItem(it, o, now),
  done: () => toggleDone(it, now),
  defer: () => deferItem(it, { reason: o.reason, toDate: o.toDate }, now),
})[o.op]();

export const applyProposal = (ops, items, now, makeId) => ops.reduce((acc, o, n) => {
  if (o.op === 'add') {
    const doc = { ...newItem({ ...o, durationMin: o.durationMin ?? itemDurationMin(o) }, now, makeId(n)), ...(o.pursuitId ? { pursuitId: o.pursuitId } : {}) };
    return { writes: [...acc.writes, doc], undo: [...acc.undo, { remove: doc.id }] };
  }
  const it = items.find((i) => i.id === o.id);
  return { writes: [...acc.writes, applyOne(o, it, now)], undo: [...acc.undo, { put: it }] };
}, { writes: [], undo: [] });

export const undoSteps = (undo) => ({ puts: undo.filter((u) => u.put).map((u) => u.put), removes: undo.filter((u) => u.remove).map((u) => u.remove) });

const when = (o) => {
  if (!o.date) return 'the inbox';
  const m = Number.isInteger(o.startMin) ? o.startMin : Number.isInteger(o.slot) ? o.slot * 60 : null;
  return `${o.date}${m !== null ? ` ${formatMin(m)}` : ''}`;
};
export const describeOp = (o, titles) => {
  const t = `“${titles[o.id] ?? o.title ?? o.id}”`;
  if (o.op === 'add') return `Add ${t} to ${when(o)}`;
  if (o.op === 'done') return `Mark ${t} done`;
  if (o.op === 'defer') return `Defer ${t} to ${o.toDate} (${o.reason})`;
  return `${o.op === 'move' ? 'Move' : 'Schedule'} ${t} to ${when(o)}`;
};
