// Cost, tokens and latency of one eval run, from its trace records (pure, T10: "cost from traces"). Every attempt counts,
// retries included, because the provider bills them. A call with no price makes the run's cost unknown, never 0.
export const totalsOf = (records, traceId) => {
  const ts = records.filter((r) => r.type === 'trace' && r.traceId === traceId);
  const unpriced = ts.filter((t) => !Number.isFinite(t.cost?.amount));
  return {
    attempts: ts.length,
    cost: unpriced.length ? null : ts.reduce((a, t) => a + t.cost.amount, 0),
    tokens: { input: ts.reduce((a, t) => a + (t.usage?.input ?? 0), 0), output: ts.reduce((a, t) => a + (t.usage?.output ?? 0), 0),
      reasoning: ts.reduce((a, t) => a + (t.usage?.reasoning ?? 0), 0) },
    ms: ts.reduce((a, t) => a + (t.timing?.totalMs ?? 0), 0),
  };
};

export const spentOf = (rows) => rows.reduce((a, r) => a + (r?.cost ?? 0), 0);
