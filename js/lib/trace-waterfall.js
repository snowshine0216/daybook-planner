// Span waterfall of one pipeline (pure, T9). LLM calls are stamped when they start; spans are stamped when they end.
const rowsOf = (calls, spans) => [
  ...calls.map((c) => ({ kind: 'llm', id: c.id, name: c.job, model: c.model, status: c.status, start: Date.parse(c.ts), ms: c.timing?.totalMs ?? 0 })),
  ...spans.map((s) => ({ kind: s.kind ?? 'det', id: s.spanId, name: s.name, start: Date.parse(s.ts) - (s.totalMs ?? 0), ms: s.totalMs ?? 0, result: s.result ?? null })),
].sort((a, b) => a.start - b.start);

const pct = (n) => Math.round(n * 10) / 10;

export const waterfall = (calls, spans) => {
  const rows = rowsOf(calls, spans);
  if (!rows.length) return { totalMs: 0, rows: [] };
  const t0 = Math.min(...rows.map((r) => r.start));
  const totalMs = Math.max(...rows.map((r) => r.start + r.ms)) - t0;
  const span = Math.max(1, totalMs);
  return { totalMs, rows: rows.map(({ start, ...r }) => ({ ...r, atMs: start - t0, offsetPct: pct(((start - t0) / span) * 100), widthPct: Math.max(0.5, pct((r.ms / span) * 100)) })) };
};
