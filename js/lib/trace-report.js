// Text report of traces (pure, T9) for `npm run traces -- --since 7d --report`.
import { kpis, costByJobModel, labelCounts } from './trace-stats.js';
import { addDays } from './dates.js';

const yuan = (n) => `¥${n.toFixed(4)}`;
const secs = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)}s`);
const pad = (s, n) => String(s).padEnd(n);

export const sinceDate = (since, today) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(since ?? '')) return since;
  const days = Number(/^(\d+)d$/.exec(since ?? '')?.[1] ?? 7);
  return addDays(today, -(Math.max(1, days) - 1));
};

export const traceReport = (list, today, from) => {
  const k = kpis(list, today);
  const head = `Traces ${from} → ${today}: ${k.calls} calls · ${yuan(k.costTotal)} · p50 ${secs(k.p50)} · p95 ${secs(k.p95)} · errors ${Math.round(k.errorRate * 100)}%`;
  const rows = costByJobModel(list).map((r) => `  ${pad(r.job, 22)} ${pad(r.model, 16)} ${pad(r.calls, 5)} ${pad(yuan(r.cost), 10)} p50 ${secs(r.p50)}`);
  const labels = labelCounts(list).map((r) => `  ${pad(r.label, 22)} ${pad(r.count, 5)} ${r.job} · ${r.model}`);
  return [head, '', 'Cost by job × model', ...rows, '', 'Labels', ...(labels.length ? labels : ['  (none)']), ''].join('\n');
};
