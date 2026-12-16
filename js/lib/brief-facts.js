// The facts a brief is written from (T14, pure). Every number the brief may quote is here, computed by code; the LLM only
// words them. Notes are counted, never quoted (D4).
import { addDays, startOfWeek, timeLabel, toKey } from './dates.js';
import { weekKeyOf } from './roadmap-weeks.js';
import { itemHours, compareItems, inboxItems, overdueItems } from './model.js';
import { goalProgress, paceLabel } from './progress.js';
import { taskGoal } from './overview.js';

const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
const timed = (i) => Number.isInteger(i.slot);
const block = (goalOf) => (i) => ({ title: i.title, time: timed(i) ? timeLabel(i.slot, itemHours(i)) : 'any time', hours: itemHours(i), status: i.status,
  ...(goalOf(i) ? { goal: goalOf(i).title } : {}) });
// Today's tasks, timed by hour then the untimed ones (the Day view's Any-time lane counts too: T14 grade M3).
const dayOf = (items, date) => [...items.filter((i) => i.date === date && timed(i)).toSorted(compareItems), ...items.filter((i) => i.date === date && !timed(i))];
// Done today: on today's list, or finished today (doneAt) though dated earlier.
const doneToday = (items, date) => items.filter((i) => i.status === 'done' && (i.date === date || (i.doneAt && toKey(new Date(i.doneAt)) === date)));
// Still ahead: untimed, or timed and not yet over (T14 grade N8).
const ahead = (i, nowHour) => !timed(i) || !Number.isInteger(nowHour) || i.slot + itemHours(i) > nowHour;
const goalsOf = (data, ctx) => data.goals.filter((g) => g.kind === 'outcome').map((g) => ({ g, p: goalProgress(g, data, ctx) }));
const paceFacts = (data, ctx) => goalsOf(data, ctx).map(({ g, p }) => ({ title: g.title, status: p.status, pace: paceLabel(p), doneHours: p.done, expectedHours: p.expected }));

const morning = (data, ctx) => {
  const list = dayOf(data.items, ctx.today);
  const overdue = overdueItems(data.items, ctx.today);
  return { kind: 'morning', date: ctx.today, today: list.map(block(taskGoal(data))), top: list.filter((i) => i.status === 'open' && ahead(i, ctx.nowHour)).slice(0, 3).map((i) => i.title),
    overdue: { count: overdue.length, titles: overdue.slice(0, 5).map((i) => i.title) }, inbox: inboxItems(data.items).length, goals: paceFacts(data, ctx) };
};

const evening = (data, ctx) => {
  const today = dayOf(data.items, ctx.today);
  const done = doneToday(data.items, ctx.today).map((i) => ({ title: i.title, hours: itemHours(i) }));
  const deferred = data.items.flatMap((i) => (i.defers ?? []).filter((d) => d.fromDate === ctx.today).map((d) => ({ title: i.title, reason: d.reason })));
  return { kind: 'evening', date: ctx.today, done, doneHours: sum(done, (d) => d.hours), open: today.filter((i) => i.status === 'open').map(block(taskGoal(data))),
    deferred, notesToday: data.notes.filter((n) => n.date === ctx.today).length, goals: paceFacts(data, ctx) };
};

const targetOf = (data, ids, week) => sum(data.weekTargets.filter((t) => ids.has(t.pursuitId) && t.weekKey === week), (t) => t.hours);
const weekly = (data, ctx, ops = []) => {
  const [monday, week, next] = [startOfWeek(ctx.today), weekKeyOf(ctx.today), weekKeyOf(addDays(startOfWeek(ctx.today), 7))];
  const goals = goalsOf(data, ctx).map(({ g, p }) => {
    const ids = new Set(data.pursuits.filter((x) => x.goalId === g.id).map((x) => x.id));
    const doneHoursThisWeek = sum(data.items.filter((i) => ids.has(i.pursuitId) && i.status === 'done' && i.date >= monday && i.date <= ctx.today), itemHours);
    // Field names carry the unit: live, a model read a bare "doneThisWeek" as a task count (T14 grade N5).
    return { title: g.title, status: p.status, pace: paceLabel(p), doneHoursThisWeek, targetHoursThisWeek: targetOf(data, ids, week), targetHoursNextWeek: targetOf(data, ids, next) };
  });
  const plan = ops.map((o) => ({ title: o.title, date: o.date, time: timeLabel(o.slot, o.hours), hours: o.hours }));
  return { kind: 'weekly', week, goals, nextWeek: { blocks: ops.length, hours: sum(ops, (o) => o.hours), plan } };
};

const BUILD = { morning, evening, weekly };
export const briefFacts = (kind, data, ctx, ops) => BUILD[kind](data, ctx, ops);
