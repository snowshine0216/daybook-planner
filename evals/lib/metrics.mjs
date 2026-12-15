// Eval metrics (pure, T10, SPEC §7): per suite × model — raw pass, pass after repair, fallback rate, infeasible honesty,
// JSON validity, call errors (timeouts, HTTP), latency p50/p95, tokens, cost per case and per suite (CNY from traces), and cases stable across repeats.
import { percentile } from '../../js/lib/trace-stats.js';

const rate = (list, ok) => (list.length ? list.filter(ok).length / list.length : null);
const sum = (list, f) => list.reduce((a, x) => a + (Number(f(x)) || 0), 0);
// A run where every call answered: only these have a known cost and token count (T10 grade S2).
const answered = (r) => r.calls.length > 0 && r.calls.every((c) => c.status === 'ok' || c.status === 'json_invalid');
const avg = (list, f) => (list.length ? sum(list, f) / list.length : null);
const groups = (rows) => [...new Set(rows.map((r) => `${r.suite}\u0000${r.model}`))].sort().map((k) => k.split('\u0000'));

const stable = (rows) => {
  const byCase = Object.groupBy(rows, (r) => r.caseId);
  return Object.values(byCase).filter((rs) => rs.every((r) => r.final) || rs.every((r) => !r.final)).length / Math.max(1, Object.keys(byCase).length);
};

export const metricsOf = (rows) => groups(rows).map(([suite, model]) => {
  const rs = rows.filter((r) => r.suite === suite && r.model === model);
  const calls = rs.flatMap((r) => r.calls);
  const infeasible = rs.filter((r) => r.tags?.includes('infeasible') && answered(r));
  const known = rs.filter((r) => answered(r) && Number.isFinite(r.cost));
  return { suite, model, runs: rs.length, cases: new Set(rs.map((r) => r.caseId)).size,
    rawPass: rate(rs, (r) => r.raw), finalPass: rate(rs, (r) => r.final), fallbackRate: rate(rs, (r) => r.fallback),
    infeasibleHonest: infeasible.length ? rate(infeasible, (r) => r.final) : null,
    jsonValid: rate(calls.filter((c) => c.status === 'ok' || c.status === 'json_invalid'), (c) => c.status === 'ok'),
    callErrors: rate(calls, (c) => c.status !== 'ok' && c.status !== 'json_invalid'),
    p50Ms: percentile(rs.map((r) => r.ms), 50), p95Ms: percentile(rs.map((r) => r.ms), 95),
    tokensPerRun: known.length ? Math.round(avg(known, (r) => (r.tokens?.input ?? 0) + (r.tokens?.output ?? 0))) : null,
    costPerRun: avg(known, (r) => r.cost), costSuite: sum(rs, (r) => r.cost), costUnknown: rs.length - known.length, stable: stable(rs) };
});

// The most common problems per suite × model, so a failing check is one line, not 72.
export const topProblems = (rows, n = 5) => groups(rows).map(([suite, model]) => {
  const counts = rows.filter((r) => r.suite === suite && r.model === model && !r.final).flatMap((r) => r.problems ?? [])
    .reduce((a, p) => ({ ...a, [p]: (a[p] ?? 0) + 1 }), {});
  return { suite, model, top: Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n) };
});
