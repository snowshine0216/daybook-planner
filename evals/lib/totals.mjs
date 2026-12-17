// Cost, tokens and latency of one eval run, from its trace records (pure, T10: "cost from traces"). Every attempt counts,
// retries included, because the provider bills them. A call with no price, or an attempt that never answered (timeout,
// network error: no usage, but the provider may still bill it, T10 grade S2), makes the run's cost unknown, never 0.
const NO_ANSWER = new Set(['timeout', 'network_error']);

export const totalsOf = (records, traceId) => {
  const ts = records.filter((r) => r.type === 'trace' && r.traceId === traceId);
  const unknown = ts.filter((t) => !Number.isFinite(t.cost?.amount) || NO_ANSWER.has(t.status));
  const sum = (f) => ts.reduce((a, t) => a + (f(t) ?? 0), 0);
  return {
    attempts: ts.length,
    cost: unknown.length ? null : sum((t) => t.cost.amount),
    tokens: { input: sum((t) => t.usage?.input), output: sum((t) => t.usage?.output), reasoning: sum((t) => t.usage?.reasoning) },
    ms: sum((t) => t.timing?.totalMs),
    bands: [...new Set(ts.map((t) => t.cost?.band).filter(Boolean))],
  };
};

export const spentOf = (rows) => rows.reduce((a, r) => a + (r?.cost ?? 0), 0);
