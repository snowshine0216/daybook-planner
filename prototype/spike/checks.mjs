// Throwaway spike grader: deterministic hard-constraint checks on a proposed schedule. Pure.
const dayOfWeek = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const isWeekend = (date) => [0, 6].includes(dayOfWeek(date));
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const hoursOf = (b) => Array.from({ length: b.hours }, (_, i) => b.slot + i);

const windowsFor = (input, date) => input.availability[isWeekend(date) ? 'weekend' : 'weekday'];
const inWindows = (input, b) => hoursOf(b).every((h) => windowsFor(input, b.date).some(([a, z]) => h >= a && h < z));

const shapeErrors = (out) => {
  if (!out || !Array.isArray(out.blocks)) return ['missing blocks[]'];
  return out.blocks.flatMap((b, i) => (
    typeof b.date === 'string' && Number.isInteger(b.slot) && Number.isInteger(b.hours) && b.hours > 0 && typeof b.pursuitId === 'string'
      ? [] : [`block ${i} malformed`]));
};

const overlapErrors = (input, blocks) => {
  const taken = input.busy.flatMap((b) => hoursOf(b).map((h) => `${b.date}@${h}`));
  const seen = new Set(taken);
  return blocks.flatMap((b) => hoursOf(b).flatMap((h) => {
    const k = `${b.date}@${h}`;
    if (seen.has(k)) return [`overlap at ${k}`];
    seen.add(k);
    return [];
  }));
};

const perDay = (blocks) => blocks.reduce((acc, b) => ({ ...acc, [b.date]: (acc[b.date] ?? 0) + b.hours }), {});
const perPursuit = (blocks) => blocks.reduce((acc, b) => ({ ...acc, [b.pursuitId]: (acc[b.pursuitId] ?? 0) + b.hours }), {});

export const gradeSchedule = (input, feasible, out) => {
  const shape = shapeErrors(out);
  if (shape.length) return { pass: false, violations: shape };
  const blocks = out.blocks;
  const ids = new Set(input.pursuits.map((p) => p.id));
  const last = addDays(input.start, input.days - 1);
  const byId = Object.fromEntries(input.pursuits.map((p) => [p.id, p]));
  const scheduled = perPursuit(blocks);
  const reported = (out.unscheduled ?? []).reduce((acc, u) => ({ ...acc, [u.pursuitId]: (acc[u.pursuitId] ?? 0) + Number(u.hours ?? 0) }), {});
  const violations = [
    ...blocks.filter((b) => !ids.has(b.pursuitId)).map((b) => `unknown pursuit ${b.pursuitId}`),
    ...blocks.filter((b) => b.date < input.start || b.date > last).map((b) => `out of horizon ${b.date}`),
    ...blocks.filter((b) => !inWindows(input, b)).map((b) => `outside availability ${b.date}@${b.slot}+${b.hours}`),
    ...overlapErrors(input, blocks),
    ...Object.entries(perDay(blocks)).filter(([, h]) => h > input.dailyCapHours).map(([d, h]) => `daily cap ${d}=${h}h`),
    ...blocks.filter((b) => byId[b.pursuitId] && b.date > byId[b.pursuitId].deadline).map((b) => `after deadline ${b.pursuitId} ${b.date}`),
    ...blocks.filter((b) => byId[b.pursuitId] && (b.hours < byId[b.pursuitId].minSession || b.hours > byId[b.pursuitId].maxSession)).map((b) => `session length ${b.pursuitId} ${b.hours}h`),
    ...input.pursuits.filter((p) => (scheduled[p.id] ?? 0) > p.effortHours).map((p) => `overscheduled ${p.id} ${scheduled[p.id]}>${p.effortHours}`),
    ...input.pursuits.filter((p) => (scheduled[p.id] ?? 0) + (reported[p.id] ?? 0) !== p.effortHours)
      .map((p) => `effort not accounted ${p.id}: ${scheduled[p.id] ?? 0} scheduled + ${reported[p.id] ?? 0} reported != ${p.effortHours}`),
    ...(feasible ? input.pursuits.filter((p) => (reported[p.id] ?? 0) > 0).map((p) => `gave up on feasible ${p.id}`) : []),
    ...(!feasible && Object.values(reported).every((h) => h <= 0) ? ['infeasible but no shortfall reported'] : []),
  ];
  return { pass: violations.length === 0, violations };
};
