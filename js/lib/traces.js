// LLM trace logic (pure, shared by server, browser and evals): usage, price band, cost, record shape, folding updates.
const HOUR_MS = 3_600_000;

const shifted = (iso, offsetHours) => new Date(Date.parse(iso) + offsetHours * HOUR_MS);

export const traceDay = (iso, offsetHours = 8) => shifted(iso, offsetHours).toISOString().slice(0, 10);

// Which price band applies to a call made at `iso`. Models without a peak schedule have one band.
export const priceBand = (modelPrices, iso) => {
  const peak = modelPrices.peak;
  if (!peak) return Object.keys(modelPrices.bands)[0];
  const local = shifted(iso, peak.utcOffsetHours);
  const day = local.toISOString().slice(0, 10);
  const hour = local.getUTCHours();
  const inHours = peak.hours.some(([from, to]) => hour >= from && hour < to);
  const workday = peak.weekdays.includes(local.getUTCDay()) && !peak.holidays.includes(day);
  return workday && inHours ? 'peak' : 'offpeak';
};

// Cached tokens are a subset of input; clamp so a provider glitch can never yield a negative uncached line.
export const normalizeUsage = (raw = {}) => {
  const input = raw?.prompt_tokens ?? 0;
  const cached = raw?.prompt_cache_hit_tokens ?? raw?.prompt_tokens_details?.cached_tokens ?? 0;
  return { input, inputCached: Math.min(cached, input), output: raw?.completion_tokens ?? 0,
    reasoning: raw?.completion_tokens_details?.reasoning_tokens ?? 0 };
};

const line = (kind, tokens, rate) => ({ kind, tokens, rate, amount: (tokens * rate) / 1e6 });

// Cost of one call from provider-reported usage. Reasoning tokens are part of output (completion_tokens).
const RATE_KEYS = ['input', 'inputCached', 'output'];
const ratesOk = (r) => Boolean(r) && RATE_KEYS.every((k) => Number.isFinite(r[k]));
const noCost = (prices, reason) => ({ currency: prices?.currency ?? null, amount: null, priceVersion: prices?.version ?? null, reason });

// A missing or malformed price never throws: the call is already paid for, so the trace must still be written.
export const costOf = (usage, model, prices, iso) => {
  const m = prices?.models?.[model];
  if (!m) return noCost(prices, `no price for ${model}`);
  const band = m.bands ? priceBand(m, iso) : null;
  const rates = m.bands?.[band];
  if (!ratesOk(rates)) return noCost(prices, `malformed price for ${model} (${band})`);
  const lines = [
    line('input', usage.input - usage.inputCached, rates.input),
    line('inputCached', usage.inputCached, rates.inputCached),
    line('output', usage.output, rates.output),
  ];
  const amount = lines.reduce((a, l) => a + l.amount, 0);
  const estimate = m.cachedPriceVerified === false && usage.inputCached > 0;
  return { currency: prices.currency, amount, band, priceVersion: prices.version, lines, ...(estimate ? { estimate: true } : {}) };
};

const MODEL_PRICE_ID = { 'qwen-nothink': 'qwen3.8-flash' };

export const buildTrace = (c) => {
  const usage = normalizeUsage(c.usageRaw);
  return {
    type: 'trace', id: c.id, traceId: c.traceId, parentId: c.parentId ?? null, ts: c.at, job: c.job,
    promptVersion: c.promptVersion ?? null, appVersion: c.appVersion ?? null, provider: c.provider, model: c.model,
    params: c.params ?? {}, request: c.request, response: c.response ?? null, usage, usageRaw: c.usageRaw ?? null,
    timing: c.timing, attempt: c.attempt, cost: costOf(usage, MODEL_PRICE_ID[c.model] ?? c.model, c.prices, c.at),
    status: c.status, error: c.error ?? null, outcome: null, labels: [],
  };
};

const mergeOutcome = (a, b) => ({ ...(a ?? {}), ...b });

const applyUpdate = (t, r) => (r.type === 'outcome' ? { ...t, outcome: mergeOutcome(t.outcome, r.outcome) } : { ...t, labels: r.labels });

// JSONL is append-only: later {type:'outcome'|'labels'} records update the trace with the same id.
// Two passes so an update read before its trace (clock skew across day files) still applies.
// One local Map accumulator: traces are kept forever and copying a Map per record would be quadratic.
export const foldTraces = (records) => {
  const byId = records.filter((r) => r.type === 'trace').reduce((m, r) => m.set(r.id, r), new Map());
  records.filter((r) => r.type !== 'trace' && byId.has(r.id)).forEach((r) => byId.set(r.id, applyUpdate(byId.get(r.id), r)));
  return [...byId.values()];
};
