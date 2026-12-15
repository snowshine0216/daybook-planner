// Scheduler input checks (pure). Greedy and the validator refuse bad input instead of crashing or blaming the LLM.
import { addDays } from './dates.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const validDate = (d) => typeof d === 'string' && DATE_RE.test(d) && addDays(d, 0) === d;
const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const err = (message) => ({ code: 'input', message, pin: false });

const windowOk = (w) => Array.isArray(w) && w.length === 2 && int(w[0], 0, 23) && int(w[1], 1, 24) && w[0] < w[1];
const windowsOk = (ws) => Array.isArray(ws) && ws.every(windowOk);

const availabilityErrors = (input) => {
  const t = input.availability ?? {};
  const lists = t.byDay ? Object.values(t.byDay) : [t.weekday ?? [], t.weekend ?? []];
  const bad = lists.some((ws) => !windowsOk(ws)) ? [err('free-time windows must be whole hours [from, to) inside 0-24')] : [];
  const overrides = Object.entries(input.overrides ?? {});
  const badOv = overrides.filter(([d, ws]) => !validDate(d) || !windowsOk(ws)).map(([d]) => err(`override ${d} is malformed`));
  return [...bad, ...badOv];
};

const pursuitErrors = (p) => [
  ...(typeof p?.id === 'string' && p.id ? [] : [err('a pursuit has no id')]),
  ...(int(p?.effortHours, 1, 1000) ? [] : [err(`${p?.id}: effort must be whole hours (1-1000)`)]),
  ...(validDate(p?.deadline) ? [] : [err(`${p?.id}: deadline must be a real date`)]),
  ...(int(p?.minSession ?? 1, 1, 12) && int(p?.maxSession ?? 12, 1, 12) && (p?.minSession ?? 1) <= (p?.maxSession ?? 12)
    ? [] : [err(`${p?.id}: sessions must be 1-12h with min ≤ max`)]),
];

// Follows `after` links; a chain that revisits a pursuit is a cycle.
const inCycle = (byId, p) => {
  const walk = (id, seen) => (!id || !byId[id] ? false : seen.includes(id) ? true : walk(byId[id].after, [...seen, id]));
  return walk(p.after, [p.id]);
};

const prerequisiteErrors = (pursuits) => {
  const byId = Object.fromEntries(pursuits.map((p) => [p.id, p]));
  return pursuits.filter((p) => p.after).flatMap((p) => {
    if (!byId[p.after] || p.after === p.id) return [err(`${p.id}: prerequisite ${p.after} is not another pursuit`)];
    return inCycle(byId, p) ? [err(`${p.id}: prerequisites form a cycle`)] : [];
  });
};

const pursuitsErrors = (pursuits) => {
  if (!Array.isArray(pursuits)) return [err('pursuits must be a list')];
  const ids = pursuits.map((p) => p?.id);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => err(`duplicate pursuit id ${id}`));
  const own = pursuits.flatMap(pursuitErrors);
  return [...dup, ...own, ...(own.length ? [] : prerequisiteErrors(pursuits))];
};

const busyOk = (b) => validDate(b?.date) && int(b?.slot, 0, 23) && int(b?.hours, 1, 24) && b.slot + b.hours <= 24;
const busyErrors = (busy = []) => (Array.isArray(busy) && busy.every(busyOk) ? [] : [err('busy events must be a list of {date, slot, hours}')]);

// Pins come from the user's grid edits: well-formed, for a known pursuit, each pinned once.
const pinsErrors = (pins = [], pursuits = []) => {
  if (!Array.isArray(pins)) return [err('pins must be a list')];
  const ids = new Set((Array.isArray(pursuits) ? pursuits : []).map((p) => p?.id));
  const keys = pins.map((b) => JSON.stringify([b?.pursuitId, b?.date, b?.slot, b?.hours]));
  return [
    ...pins.filter((b) => !busyOk(b) || typeof b.pursuitId !== 'string').map(() => err('a pinned block is malformed')),
    ...pins.filter((b) => busyOk(b) && typeof b.pursuitId === 'string' && !ids.has(b.pursuitId)).map((b) => err(`a pinned block belongs to unknown pursuit ${b.pursuitId}`)),
    ...keys.filter((k, i) => keys.indexOf(k) !== i).map(() => err('the same block is pinned twice')),
  ];
};

// Hours already planned per date: a plain {date: whole hours 0-24} map, optional.
const plannedErrors = (planned) => {
  if (planned === undefined) return [];
  if (!planned || typeof planned !== 'object' || Array.isArray(planned)) return [err('planned must be {date: hours}')];
  return Object.entries(planned).filter(([d, h]) => !validDate(d) || !int(h, 0, 24)).map(([d]) => err(`planned hours for ${d} must be a real date and whole hours (0-24)`));
};

export const inputErrors = (input) => [
  ...(validDate(input?.start) ? [] : [err('start must be a real date')]),
  ...(int(input?.days, 1, 62) ? [] : [err('days must be 1-62')]),
  ...(int(input?.dailyCapHours, 1, 24) ? [] : [err('daily cap must be whole hours (1-24)')]),
  ...availabilityErrors(input ?? {}),
  ...busyErrors(input?.busy),
  ...pursuitsErrors(input?.pursuits),
  ...pinsErrors(input?.pins, input?.pursuits),
  ...plannedErrors(input?.planned),
];
