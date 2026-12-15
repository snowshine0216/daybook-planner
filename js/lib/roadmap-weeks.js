// Week level of the roadmap (pure, T7): ISO week keys, weekly free capacity, and week targets per pursuit.
// Targets cover the current and next month (rolling horizon, D8); code spreads each pursuit's effort evenly, the user may pin.
import { addDays, startOfWeek, isoWeek, pad, daysBetween, addMonths, firstOfMonth, daysInMonth } from './dates.js';
import { windowsFor } from './availability.js';

export const weekKeyOf = (date) => { const { year, week } = isoWeek(date); return `${year}-W${pad(week)}`; };
export const mondayOf = (weekKey) => {
  const [year, week] = weekKey.split('-W').map(Number);
  return addDays(startOfWeek(`${year}-01-04`), (week - 1) * 7);
};

// Last day of next month: weekly targets exist only up to here; later months stay at month level.
export const horizonEnd = (today) => { const next = addMonths(firstOfMonth(today), 1); return `${next.slice(0, 7)}-${pad(daysInMonth(next))}`; };

const freeOn = (ctx, date) => windowsFor(ctx, date).reduce((a, [from, to]) => a + (to - from), 0);
// Hours a week can hold: per day the smaller of free time and the daily cap; days before today do not count.
export const weekCapacity = (ctx, weekKey) => Array.from({ length: 7 }, (_, i) => addDays(mondayOf(weekKey), i))
  .filter((d) => d >= ctx.today).reduce((a, d) => a + Math.min(freeOn(ctx, d), ctx.dailyCapHours), 0);

const weeksFrom = (from, to) => (from > to ? [] : Array.from({ length: Math.floor(daysBetween(startOfWeek(from), startOfWeek(to)) / 7) + 1 },
  (_, i) => weekKeyOf(addDays(startOfWeek(from), i * 7))));

// n weeks share `hours`: whole hours, earlier weeks take the remainder first.
const spread = (hours, n) => Array.from({ length: n }, (_, i) => Math.floor(hours / n) + (i < hours % n ? 1 : 0));

const startOf = (tree, p, today) => {
  const month = tree.milestones.find((m) => m.key === p.milestoneKey)?.month;
  const first = month ? `${month}-01` : today;
  return first > today ? first : today;
};

const targetsFor = (tree, p, today, end) => {
  const weeks = weeksFrom(startOf(tree, p, today), p.deadline);
  const pinned = (tree.weekTargets ?? []).filter((t) => t.pinned && t.pursuitKey === p.key && weeks.includes(t.weekKey));
  const open = weeks.filter((w) => !pinned.some((t) => t.weekKey === w));
  const rest = Math.max(0, p.effortHours - pinned.reduce((a, t) => a + t.hours, 0));
  const auto = open.map((w, i) => ({ weekKey: w, pursuitKey: p.key, hours: spread(rest, open.length)[i] }));
  const last = weekKeyOf(end);
  return [...pinned, ...auto].filter((t) => t.weekKey <= last && (t.hours > 0 || t.pinned)).sort((a, b) => a.weekKey.localeCompare(b.weekKey));
};

export const planWeekTargets = (tree, ctx) => {
  const end = horizonEnd(ctx.today);
  return tree.pursuits.filter((p) => p.deadline && p.deadline >= ctx.today).flatMap((p) => targetsFor(tree, p, ctx.today, end));
};
