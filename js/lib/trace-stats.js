// Trace stats (pure, T9): the error-analysis numbers of the Traces screen and the `npm run traces` report.
import { traceDay } from './traces.js';

const amount = (t) => Number(t.cost?.amount) || 0;
export const sumCost = (list) => list.reduce((a, t) => a + amount(t), 0);

// Implicit label: what the user did with the answer, else what the pipeline did with it (SPEC §5).
export const outcomeOf = (t) => {
  const o = t.outcome ?? {};
  const action = o.user?.action;
  if (action === 'accepted') return o.user.edited || o.user.edits > 0 ? 'accepted_edited' : 'accepted';
  if (action) return action;
  if (o.fallback) return 'fallback';
  if (o.repairedBy) return 'repaired';
  if (o.validator) return o.validator.ok === false ? 'invalid' : 'validated';
  return 'none';
};
export const OUTCOMES = ['accepted', 'accepted_edited', 'regenerated', 'discarded', 'undone', 'repaired', 'fallback', 'validated', 'invalid', 'none'];

const day = (t) => traceDay(t.ts);
const MATCH = {
  job: (t, v) => t.job === v,
  model: (t, v) => t.model === v,
  status: (t, v) => (v === 'error' ? t.status !== 'ok' : t.status === v),
  outcome: (t, v) => outcomeOf(t) === v,
  label: (t, v) => (t.labels ?? []).includes(v),
  from: (t, v) => day(t) >= v,
  to: (t, v) => day(t) <= v,
};
export const filterTraces = (list, filters = {}) => {
  const active = Object.entries(filters).filter(([k, v]) => MATCH[k] && v);
  return list.filter((t) => active.every(([k, v]) => MATCH[k](t, v)));
};

// Nearest rank: the smallest value with at least p% of values at or below it.
export const percentile = (values, p) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
};
const latencies = (list) => list.map((t) => t.timing?.totalMs).filter(Number.isFinite);

export const kpis = (list, today) => {
  const ms = latencies(list);
  return { calls: list.length, costTotal: sumCost(list), costToday: sumCost(list.filter((t) => day(t) === today)),
    costMonth: sumCost(list.filter((t) => day(t).slice(0, 7) === today.slice(0, 7))), p50: percentile(ms, 50), p95: percentile(ms, 95),
    errorRate: list.length ? list.filter((t) => t.status !== 'ok').length / list.length : 0 };
};

const groupBy = (list, key) => list.reduce((m, t) => m.set(key(t), [...(m.get(key(t)) ?? []), t]), new Map());

export const costByJobModel = (list) => [...groupBy(list, (t) => `${t.job}\u0000${t.model}`).values()]
  .map((g) => ({ job: g[0].job, model: g[0].model, calls: g.length, cost: sumCost(g), p50: percentile(latencies(g), 50) }))
  .sort((a, b) => b.cost - a.cost || a.job.localeCompare(b.job) || a.model.localeCompare(b.model));

export const labelCounts = (list) => [...groupBy(list.flatMap((t) => (t.labels ?? []).map((label) => ({ job: t.job, model: t.model, label }))),
  (r) => `${r.job}\u0000${r.model}\u0000${r.label}`).values()]
  .map((g) => ({ ...g[0], count: g.length }))
  .sort((a, b) => a.job.localeCompare(b.job) || a.model.localeCompare(b.model) || b.count - a.count || a.label.localeCompare(b.label));
