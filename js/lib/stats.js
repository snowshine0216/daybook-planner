// Pure period statistics for the review.
import { inRange, rangeKeys } from './dates.js';
import { CATEGORIES } from './model.js';

const reasonCounts = (events) => {
  const groups = events.reduce((acc, e) => {
    const label = String(e.reason ?? '').trim() || 'No reason given';
    const k = label.toLowerCase();
    const prev = acc[k] ?? { reason: label, count: 0 };
    return { ...acc, [k]: { ...prev, count: prev.count + 1 } };
  }, {});
  return Object.values(groups).sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
};

const byCategory = (scheduled) => CATEGORIES.map((c) => {
  const mine = scheduled.filter((i) => i.category === c.id);
  return { ...c, planned: mine.length, done: mine.filter((i) => i.status === 'done').length };
});

export const periodStats = (items, range) => {
  const scheduled = items.filter((i) => inRange(i.date, range));
  const deferEvents = items.flatMap((i) => (i.defers ?? [])
    .filter((d) => inRange(d.fromDate, range))
    .map((d) => ({ ...d, itemId: i.id, title: i.title, category: i.category })));
  const planned = new Set([...scheduled.map((i) => i.id), ...deferEvents.map((d) => d.itemId)]).size;
  const doneItems = scheduled.filter((i) => i.status === 'done');
  const openItems = scheduled.filter((i) => i.status !== 'done');
  return {
    planned, done: doneItems.length, rate: planned ? doneItems.length / planned : 0,
    movedOut: planned - doneItems.length - openItems.length,
    doneItems, openItems, deferEvents, reasons: reasonCounts(deferEvents), byCategory: byCategory(scheduled),
  };
};

export const dailySeries = (items, range) => {
  const defers = items.flatMap((i) => i.defers ?? []);
  return rangeKeys(range).map((key) => {
    const day = items.filter((i) => i.date === key);
    return {
      key,
      planned: day.length,
      done: day.filter((i) => i.status === 'done').length,
      deferred: defers.filter((d) => d.fromDate === key).length,
    };
  });
};
