// Price band per model (pure, T10 grade S3): deepseek bills 2× at Beijing peak hours, so a cost comparison must say
// which band its calls ran in. Trace bands (rows[].bands) win; older results fall back to the run start in the traceId.
import { priceBand } from '../../js/lib/traces.js';

const PRICE_ID = { 'qwen-nothink': 'qwen3.8-flash' };
const startOf = (traceId) => {
  const m = /^ev_(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)_/.exec(traceId ?? '');
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z` : null;
};
const bandOf = (row, m) => row.bands?.[0] ?? (startOf(row.traceId) ? priceBand(m, startOf(row.traceId)) : null);

export const bandSummary = (rows, prices) => [...new Set(rows.map((r) => r.model))].sort().flatMap((model) => {
  const m = prices?.models?.[PRICE_ID[model] ?? model];
  if (!m?.bands || Object.keys(m.bands).length < 2 || !m.bands.peak || !m.bands.offpeak) return [];
  const counts = rows.filter((r) => r.model === model).map((r) => bandOf(r, m)).filter(Boolean)
    .reduce((a, b) => ({ ...a, [b]: (a[b] ?? 0) + 1 }), {});
  return [{ model, counts, ratio: m.bands.peak.output / m.bands.offpeak.output }];
});
