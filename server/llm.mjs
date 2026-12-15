// LLM gateway (I/O): the only code that calls providers. Every attempt writes exactly one trace (D6/D7).
import { randomUUID } from 'node:crypto';
import { buildTrace } from '../js/lib/traces.js';
import { authHeaders } from './providers.mjs';

const RETRYABLE = new Set(['timeout', 'network_error', 'http_5xx']);

const requestBody = (p, { messages, params = {}, json }) => ({
  model: p.model, messages, ...p.extra, ...params, ...(json ? { response_format: { type: 'json_object' } } : {}),
});

const parseContent = (text, json) => {
  if (!json) return { ok: true, value: null };
  try { return { ok: true, value: JSON.parse(text) }; } catch { return { ok: false, value: null }; }
};

// One HTTP attempt → a plain result (never throws).
const attempt = async ({ fetchFn, p, key, body, timeoutMs, json }) => {
  const t0 = performance.now();
  try {
    const res = await fetchFn(p.url, { method: 'POST', headers: authHeaders(key), body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    const ttfbMs = Math.round(performance.now() - t0);
    const env = await res.json().catch(() => ({}));
    const timing = { ttfbMs, totalMs: Math.round(performance.now() - t0) };
    if (!res.ok) return { status: 'http_error', retryKind: res.status >= 500 || res.status === 429 ? 'http_5xx' : null, timing, usageRaw: env.usage, response: { httpStatus: res.status, text: null }, error: env.error?.message ?? JSON.stringify(env).slice(0, 300) };
    const choice = env.choices?.[0] ?? {};
    const text = choice.message?.content ?? '';
    const parsed = parseContent(text, json);
    return { status: parsed.ok ? 'ok' : 'json_invalid', timing, usageRaw: env.usage, parsed: parsed.value,
      response: { httpStatus: res.status, text, reasoning: choice.message?.reasoning_content ?? null, finishReason: choice.finish_reason ?? null } };
  } catch (e) {
    const timedOut = e.name === 'TimeoutError' || e.name === 'AbortError';
    return { status: timedOut ? 'timeout' : 'network_error', retryKind: timedOut ? 'timeout' : 'network_error', timing: { ttfbMs: null, totalMs: Math.round(performance.now() - t0) }, response: null, error: e.message };
  }
};

export const createGateway = ({ registry, env, fetchFn = fetch, traces, prices, timeoutMs = 60_000, now = () => new Date().toISOString(), ids = randomUUID, appVersion = null }) => {
  const record = (req, p, n, r, id) => traces.append(buildTrace({
    id, traceId: req.traceId, parentId: req.parentId, at: now(), job: req.job, model: req.model, provider: p.provider,
    params: { ...p.extra, ...(req.params ?? {}), json: Boolean(req.json) }, request: { messages: req.messages }, response: r.response,
    usageRaw: r.usageRaw, timing: r.timing, attempt: n, status: r.status, error: r.error, prices, promptVersion: req.promptVersion, appVersion,
  }));
  const once = async (req, p, n) => {
    const key = env[p.keyEnv];
    const id = `tr_${ids()}`;
    const r = key ? await attempt({ fetchFn, p, key, body: requestBody(p, req), timeoutMs, json: req.json })
      : { status: 'no_key', timing: { ttfbMs: null, totalMs: 0 }, response: null, error: `${p.keyEnv} is not set` };
    await record(req, p, n, r, id);
    return { ...r, id };
  };
  const call = async (input) => {
    const p = registry[input.model];
    if (!p) return { ok: false, status: 'unknown_model', error: `unknown model ${input.model}` };
    const req = { ...input, traceId: input.traceId ?? `pl_${ids()}` };
    const first = await once(req, p, 1);
    const last = RETRYABLE.has(first.retryKind) ? await once(req, p, 2) : first;
    return { ok: last.status === 'ok', status: last.status, id: last.id, traceId: req.traceId, text: last.response?.text ?? null,
      json: last.parsed ?? null, usageRaw: last.usageRaw ?? null, ms: last.timing.totalMs, error: last.error ?? null };
  };
  return { call };
};
