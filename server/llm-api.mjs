// /api/llm and /api/traces routes (I/O). Prompts are built by pure code in js/lib; the server forwards and traces.
import { readBody, parseJson, sendJson } from './http.mjs';
import { keyStatus } from './providers.mjs';
import { exportTraces, promoteTrace } from './trace-api.mjs';

const JOB_RE = /^[\w.-]{1,60}$/;

export const llmRequestError = (job, body, registry) => {
  if (!JOB_RE.test(job)) return 'job must be 1-60 chars of letters, digits, _ . -';
  if (!body || !registry[body.model]) return `unknown model ${body?.model}`;
  const ok = Array.isArray(body.messages) && body.messages.length > 0
    && body.messages.every((m) => typeof m?.role === 'string' && typeof m?.content === 'string');
  return ok ? null : 'messages must be a non-empty list of {role, content:string}';
};

const sharesNotes = (messages) => messages.some((m) => {
  try {
    const planner = JSON.parse(m.content)?.planner;
    return planner?.notesShared === true || (planner && Object.hasOwn(planner, 'notes'));
  } catch { return false; }
});

const callLlm = async (req, res, ctx, job) => {
  const { value, error } = parseJson(await readBody(req));
  const problem = error ?? llmRequestError(job, value, ctx.registry);
  if (problem) return sendJson(res, 400, { error: problem });
  if (job === 'coach.chat' && sharesNotes(value.messages)) {
    const privacy = (await ctx.store.list('settings')).find((d) => d.id === 'privacy');
    if (privacy?.notesOptIn !== true) return sendJson(res, 403, { error: 'Note sharing is off. Refresh Settings before sending notes.' });
  }
  const { model, messages, params, json, traceId, parentId, promptVersion } = value;
  return sendJson(res, 200, await ctx.gateway.call({ job, model, messages, params, json, traceId, parentId, promptVersion }));
};

// Labels as the screen keeps them: trimmed, no blanks, no duplicates (T9 grade N2).
const cleanLabels = (labels) => [...new Set(labels.map((l) => l.trim()).filter(Boolean))];

const updateTrace = async (req, res, ctx, id, kind) => {
  const { value, error } = parseJson(await readBody(req));
  const bad = error ?? (kind === 'labels' && !(Array.isArray(value?.labels) && value.labels.every((l) => typeof l === 'string')) ? 'labels must be a list of strings' : null)
    ?? (kind === 'outcome' && (!value || typeof value !== 'object' || Array.isArray(value)) ? 'outcome must be an object' : null);
  if (bad) return sendJson(res, 400, { error: bad });
  const found = await ctx.traces.update(id, kind, kind === 'labels' ? cleanLabels(value.labels) : value);
  return found ? sendJson(res, 200, { ok: true }) : sendJson(res, 404, { error: `unknown trace ${id}` });
};

const ID_RE = /^[\w.:-]{1,120}$/;
const SPAN_KINDS = ['det', 'user', 'llm'];
export const spanError = (s) => {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'span must be an object';
  if (!ID_RE.test(s.traceId ?? '') || (s.parentId != null && !ID_RE.test(s.parentId))) return 'traceId (and parentId) must be ids';
  if (!JOB_RE.test(s.name ?? '') || !SPAN_KINDS.includes(s.kind ?? 'det')) return `name must be a job-like id; kind one of ${SPAN_KINDS}`;
  return s.totalMs == null || (Number.isFinite(s.totalMs) && s.totalMs >= 0) ? null : 'totalMs must be a number ≥ 0';
};

const addSpan = async (req, res, ctx) => {
  const { value, error } = parseJson(await readBody(req));
  const bad = error ?? spanError(value);
  if (bad) return sendJson(res, 400, { error: bad });
  const { traceId, parentId, name, kind, totalMs, result } = value;
  await ctx.traces.span({ traceId, parentId, name, kind, totalMs, result });
  return sendJson(res, 201, { ok: true });
};

const decode = (s) => { try { return decodeURIComponent(s); } catch { return null; } };
const query = (url) => Object.fromEntries(new URL(url, 'http://x').searchParams);

export const handleLlm = (req, res, ctx) => {
  const [path] = req.url.split('?');
  const parts = path.split('/').slice(2).map(decode);
  if (parts.includes(null)) return sendJson(res, 400, { error: 'malformed URL encoding' });
  if (path === '/api/llm/status' && req.method === 'GET') return sendJson(res, 200, { models: keyStatus(ctx.registry, ctx.env) });
  if (parts[0] === 'llm' && parts.length === 2 && req.method === 'POST') return callLlm(req, res, ctx, parts[1]);
  if (path === '/api/traces' && req.method === 'GET') return ctx.traces.list(query(req.url)).then((l) => sendJson(res, 200, l));
  if (path === '/api/traces/spans' && req.method === 'POST') return addSpan(req, res, ctx);
  if (path === '/api/traces/export' && req.method === 'GET') return exportTraces(req, res, ctx);
  if (parts[0] === 'traces' && parts[2] === 'promote' && parts.length === 3 && req.method === 'POST') return promoteTrace(req, res, ctx, parts[1]);
  if (parts[0] === 'traces' && parts[2] === 'spans' && parts.length === 3 && req.method === 'GET') return ctx.traces.spans(parts[1]).then((l) => sendJson(res, 200, l));
  if (parts[0] === 'traces' && parts[2] === 'outcome' && req.method === 'PATCH') return updateTrace(req, res, ctx, parts[1], 'outcome');
  if (parts[0] === 'traces' && parts[2] === 'labels' && req.method === 'PUT') return updateTrace(req, res, ctx, parts[1], 'labels');
  return sendJson(res, 404, { error: 'unknown llm route' });
};
