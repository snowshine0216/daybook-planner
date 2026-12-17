// LLM gateway (I/O): with server/providers.mjs, the only code that calls providers.
// Every attempt writes exactly one trace (D6/D7), stamped with the time the attempt started.
import { randomUUID } from 'node:crypto';
import { buildTrace } from '../js/lib/traces.js';
import { authHeaders } from './providers.mjs';

const RETRYABLE = new Set(['timeout', 'network_error', 'http_5xx', 'bad_response']);
const PARAMS = new Set(['temperature', 'top_p', 'max_tokens', 'seed', 'stop', 'presence_penalty', 'frequency_penalty', 'reasoning_effort', 'enable_thinking']);
// Breakdown and its repair write a whole roadmap; qwen with thinking often needs more than 60 s (T10 eval, Snow's checkpoint).
const LONG_JOB = /(^|\.)roadmap\.(breakdown|repair)$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const pickParams = (params = {}) => Object.fromEntries(Object.entries(params ?? {}).filter(([k]) => PARAMS.has(k)));

// Provider extras (e.g. qwen-nothink's enable_thinking:false) win over request params: a model id means one config.
// Provider error text can echo a masked key tail; never store it.
export const redact = (text) => String(text ?? '').replace(/sk-[\w-]+/g, 'sk-[redacted]').replace(/\*{3,}[\w-]*/g, '[redacted]').slice(0, 300);

const requestBody = (p, req) => ({
  ...pickParams(req.params), ...p.extra, model: p.model, messages: req.messages,
  ...(req.json ? { response_format: { type: 'json_object' } } : {}),
});

const parse = (text) => { try { return { ok: true, value: JSON.parse(text) } } catch { return { ok: false, value: undefined }; } };

const classify = (res, raw, json, timing) => {
  const env = parse(raw).value;
  if (!res.ok) {
    return { status: 'http_error', retryKind: res.status >= 500 || res.status === 429 ? 'http_5xx' : null, timing, usageRaw: env?.usage,
      response: { httpStatus: res.status, text: null }, error: redact(env?.error?.message ?? raw) };
  }
  const message = env?.choices?.[0]?.message;
  if (!message) return { status: 'bad_response', retryKind: 'bad_response', timing, usageRaw: env?.usage, response: { httpStatus: res.status, text: null }, error: redact(`unexpected body: ${raw}`) };
  const text = message.content ?? '';
  const content = json ? parse(text) : { ok: true, value: null };
  return { status: content.ok ? 'ok' : 'json_invalid', timing, usageRaw: env.usage, parsed: content.value,
    response: { httpStatus: res.status, text, reasoning: message.reasoning_content ?? null, finishReason: env.choices[0].finish_reason ?? null } };
};

// One HTTP attempt → a plain result (never throws). The timeout covers reading the body too.
const attempt = async ({ fetchFn, p, key, body, timeoutMs, json }) => {
  const t0 = performance.now();
  const ms = () => Math.round(performance.now() - t0);
  const mark = { ttfbMs: null };
  try {
    const res = await fetchFn(p.url, { method: 'POST', headers: authHeaders(key), body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    mark.ttfbMs = ms();
    const raw = await res.text();
    return classify(res, raw, json, { ttfbMs: mark.ttfbMs, totalMs: ms() });
  } catch (e) {
    const timedOut = e.name === 'TimeoutError' || e.name === 'AbortError';
    const status = timedOut ? 'timeout' : 'network_error';
    return { status, retryKind: status, timing: { ttfbMs: mark.ttfbMs, totalMs: ms() }, response: null, error: redact(e.message) };
  }
};

const traceInput = (req, p, n, r, id, at, appVersion, prices) => ({
  id, traceId: req.traceId, parentId: req.parentId, at, job: req.job, model: req.model, provider: p.provider,
  params: { ...pickParams(req.params), ...p.extra, json: Boolean(req.json) }, request: { messages: req.messages }, response: r.response,
  usageRaw: r.usageRaw, timing: r.timing, attempt: n, status: r.status, error: r.error, prices, promptVersion: req.promptVersion, appVersion,
});

export const createGateway = ({ registry, env, fetchFn = fetch, traces, prices, timeoutMs = 60_000, longTimeoutMs = 180_000, retryDelayMs = 1000, now = () => new Date().toISOString(), ids = randomUUID, appVersion = null }) => {
  const once = async (req, p, n) => {
    const at = now();
    const id = `tr_${ids()}`;
    const key = env[p.keyEnv];
    const limit = LONG_JOB.test(req.job ?? '') ? longTimeoutMs : timeoutMs;
    const r = key ? await attempt({ fetchFn, p, key, body: requestBody(p, req), timeoutMs: limit, json: req.json })
      : { status: 'no_key', timing: { ttfbMs: null, totalMs: 0 }, response: null, error: `${p.keyEnv} is not set` };
    const traceError = await traces.append(buildTrace(traceInput(req, p, n, r, id, at, appVersion, prices))).then(() => null, (e) => e.message);
    return { ...r, id, traceError };
  };
  const call = async (input) => {
    const p = registry[input.model];
    if (!p) return { ok: false, status: 'unknown_model', error: `unknown model ${input.model}` };
    const req = { ...input, traceId: input.traceId ?? `pl_${ids()}` };
    const first = await once(req, p, 1);
    const last = RETRYABLE.has(first.retryKind) ? await sleep(retryDelayMs).then(() => once(req, p, 2)) : first;
    return { ok: last.status === 'ok', status: last.status, id: last.id, traceId: req.traceId, text: last.response?.text ?? null,
      json: last.parsed ?? null, usageRaw: last.usageRaw ?? null, ms: last.timing.totalMs, error: last.error ?? null, traceError: last.traceError };
  };
  return { call };
};
