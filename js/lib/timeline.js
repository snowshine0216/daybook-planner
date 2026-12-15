// Lays out a day's timed tasks: overlapping tasks form a cluster and share it in lanes. Pure.
import { itemHours, compareItems } from './model.js';

const span = (item) => ({ item, start: item.slot, end: item.slot + itemHours(item) });

// Consecutive tasks whose times overlap belong to the same cluster.
const toClusters = (spans) => spans.reduce((acc, s) => {
  const last = acc.at(-1);
  if (last && s.start < last.end) return [...acc.slice(0, -1), { end: Math.max(last.end, s.end), spans: [...last.spans, s] }];
  return [...acc, { end: s.end, spans: [s] }];
}, []);

// Each task takes the first lane that is free by its start hour.
const toLanes = (spans) => spans.reduce(({ ends, placed }, s) => {
  const free = ends.findIndex((end) => end <= s.start);
  const lane = free === -1 ? ends.length : free;
  return { ends: ends.map((e, i) => (i === lane ? s.end : e)).concat(free === -1 ? [s.end] : []), placed: [...placed, { ...s, lane }] };
}, { ends: [], placed: [] });

export const layoutDay = (items) => {
  const spans = items.filter((i) => Number.isInteger(i.slot)).sort(compareItems).map(span);
  return toClusters(spans).flatMap((c) => {
    const { ends, placed } = toLanes(c.spans);
    return placed.map((p) => ({ ...p, lanes: ends.length }));
  });
};

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export const gridColumns = (layout) => layout.reduce((acc, l) => (acc * l.lanes) / gcd(acc, l.lanes), 1);
