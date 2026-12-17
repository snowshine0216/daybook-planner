// Week level of the roadmap (pure, T7): ISO week keys, weekly free capacity, and week targets per pursuit.
// Targets cover the current and next month (rolling horizon, D8); code spreads each pursuit's effort by days, the user may pin.
import { addDays, startOfWeek, isoWeek, pad, daysBetween, addMonths, firstOfMonth, daysInMonth } from './dates.js';
import { windowsFor } from './availability.js';

export const weekKeyOf = (date) => { const { year, week } = isoWeek(date); return `${year}-W${pad(week)}`; };
export const mondayOf = (weekKey) => {
  const [year, week] = weekKey.split('-W').map(Number);
  return addDays(startOfWeek(`${year}-01-04`), (week - 1) * 7);
};

// Last day of next month: weekly targets exist only up to here; later months stay at month level.
export const horizonEnd = (today) => { const next = addMonths(firstOfMonth(today), 1); return `${next.slice(0, 7)}-${pad(daysInMonth(next))}`; };

// Free hours on a day, capped; today counts only the hours after the current one, as Plan does (T7 grade N12).
const windowsOn = (ctx, date) => (date === ctx.today && Number.isInteger(ctx.nowHour)
  ? windowsFor(ctx, date).map(([a, b]) => [Math.max(a, ctx.nowHour + 1), b]).filter(([a, b]) => b > a) : windowsFor(ctx, date));
export const dayCapacity = (ctx, date) => (date < ctx.today ? 0
  : Math.min(windowsOn(ctx, date).reduce((a, [from, to]) => a + (to - from), 0), ctx.dailyCapHours));
// Hours a week can hold: per day the smaller of free time and the daily cap; days before today do not count.
export const weekCapacity = (ctx, weekKey) => Array.from({ length: 7 }, (_, i) => addDays(mondayOf(weekKey), i)).reduce((a, d) => a + dayCapacity(ctx, d), 0);
// What is left for this roadmap: hours other accepted goals already hold that week do not count (T7 grade S4).
export const weekFree = (ctx, weekKey) => Math.max(0, weekCapacity(ctx, weekKey) - (ctx.committed?.weeks?.[weekKey] ?? 0));

const weeksFrom = (from, to) => (from > to ? [] : Array.from({ length: Math.floor(daysBetween(startOfWeek(from), startOfWeek(to)) / 7) + 1 },
  (_, i) => weekKeyOf(addDays(startOfWeek(from), i * 7))));

// Weeks share `hours` in proportion to their days inside the pursuit's window (a week split across months, or the rest of
// this week, gets its part only). Whole hours: floors first, then the largest remainders, earlier weeks on ties.
const daysIn = (w, from, to) => Array.from({ length: 7 }, (_, i) => addDays(mondayOf(w), i)).filter((d) => d >= from && d <= to).length;
const spread = (hours, weights) => {
  const total = weights.reduce((a, w) => a + w, 0) || 1;
  const exact = weights.map((w) => (hours * w) / total);
  const base = exact.map(Math.floor);
  const order = exact.map((x, i) => [x - base[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, i]) => i);
  const extra = new Set(order.slice(0, hours - base.reduce((a, b) => a + b, 0)));
  return base.map((b, i) => b + (extra.has(i) ? 1 : 0));
};

const startOf = (tree, p, today) => {
  const month = tree.milestones.find((m) => m.key === p.milestoneKey)?.month;
  const first = month ? `${month}-01` : today;
  return first > today ? first : today;
};

const targetsFor = (tree, p, today, end) => {
  const from = startOf(tree, p, today);
  const weeks = weeksFrom(from, p.deadline);
  const pinned = (tree.weekTargets ?? []).filter((t) => t.pinned && t.pursuitKey === p.key && weeks.includes(t.weekKey));
  const open = weeks.filter((w) => !pinned.some((t) => t.weekKey === w));
  const rest = Math.max(0, p.effortHours - pinned.reduce((a, t) => a + t.hours, 0));
  const share = spread(rest, open.map((w) => daysIn(w, from, p.deadline)));
  const auto = open.map((w, i) => ({ weekKey: w, pursuitKey: p.key, hours: share[i] }));
  const last = weekKeyOf(end);
  return [...pinned, ...auto].filter((t) => t.weekKey <= last && (t.hours > 0 || t.pinned)).sort((a, b) => a.weekKey.localeCompare(b.weekKey));
};

export const planWeekTargets = (tree, ctx) => {
  const end = horizonEnd(ctx.today);
  return tree.pursuits.filter((p) => p.deadline && p.deadline >= ctx.today).flatMap((p) => targetsFor(tree, p, ctx.today, end));
};
