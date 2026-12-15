// Pure calendar helpers. A "key" is a local date string 'YYYY-MM-DD'.
const DAY_MS = 864e5;
export const pad = (n) => String(n).padStart(2, '0');

const parts = (key) => key.split('-').map(Number);
export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (key) => { const [y, m, d] = parts(key); return new Date(y, m - 1, d); };
export const todayKey = (now = new Date()) => toKey(now);

export const addDays = (key, n) => { const [y, m, d] = parts(key); return toKey(new Date(y, m - 1, d + n)); };
export const daysInMonth = (key) => { const [y, m] = parts(key); return new Date(y, m, 0).getDate(); };
export const addMonths = (key, n) => {
  const [y, m, d] = parts(key);
  const first = new Date(y, m - 1 + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return toKey(new Date(first.getFullYear(), first.getMonth(), Math.min(d, last)));
};

export const weekday = (key) => (fromKey(key).getDay() + 6) % 7; // Monday = 0
export const startOfWeek = (key) => addDays(key, -weekday(key));
export const weekKeys = (key) => Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(key), i));
export const monthKey = (key) => key.slice(0, 7);
export const firstOfMonth = (key) => `${monthKey(key)}-01`;
export const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / DAY_MS);

export const monthGrid = (key) => {
  const first = firstOfMonth(key);
  const rows = Math.ceil((weekday(first) + daysInMonth(key)) / 7);
  const start = startOfWeek(first);
  return Array.from({ length: rows * 7 }, (_, i) => addDays(start, i));
};

export const isoWeek = (key) => {
  const thursday = addDays(startOfWeek(key), 3);
  const year = Number(thursday.slice(0, 4));
  const week1 = startOfWeek(`${year}-01-04`);
  return { year, week: Math.floor(daysBetween(week1, thursday) / 7) + 1 };
};

export const periodRange = (kind, key) => {
  if (kind === 'week') {
    const start = startOfWeek(key);
    const { year, week } = isoWeek(key);
    return { kind, start, end: addDays(start, 6), id: `week-${year}-W${pad(week)}` };
  }
  if (kind === 'month') {
    const mk = monthKey(key);
    return { kind, start: `${mk}-01`, end: `${mk}-${pad(daysInMonth(key))}`, id: `month-${mk}` };
  }
  return { kind: 'day', start: key, end: key, id: `day-${key}` };
};

export const inRange = (key, range) => Boolean(key) && key >= range.start && key <= range.end;
export const rangeKeys = (range) =>
  Array.from({ length: daysBetween(range.start, range.end) + 1 }, (_, i) => addDays(range.start, i));

export const shiftPeriod = (kind, key, dir) => {
  if (kind === 'month') return addMonths(key, dir);
  if (kind === 'week') return addDays(key, 7 * dir);
  return addDays(key, dir);
};

export const hourLabel = (h) => `${pad(h)}:00`;
export const timeLabel = (slot, hours = 1) => (hours > 1 ? `${hourLabel(slot)}–${hourLabel(slot + hours)}` : hourLabel(slot));
