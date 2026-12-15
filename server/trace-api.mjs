// /api/traces export and promote (I/O, T9). Export = filtered, folded traces as JSONL. Promote = the trace's input as an
// eval case under evals/cases/from-traces/, without a gold answer (gold is written in a separate pass: builder ≠ grader).
import { mkdir, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { sendJson } from './http.mjs';
import { filterTraces, outcomeOf } from '../js/lib/trace-stats.js';
import { traceDay } from '../js/lib/traces.js';

const query = (url) => Object.fromEntries(new URL(url, 'http://x').searchParams);

export const exportTraces = async (req, res, ctx) => {
  const q = query(req.url);
  const list = filterTraces(await ctx.traces.list({ from: q.from, to: q.to }), q);
  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store',
    'content-disposition': `attachment; filename="daybook-traces-${traceDay(new Date().toISOString())}.jsonl"` });
  res.end(list.map((t) => `${JSON.stringify(t)}\n`).join(''));
};

const caseOf = (t, now) => ({ id: `case_${t.id}`, job: t.job, createdAt: now,
  source: { traceId: t.id, pipeline: t.traceId, ts: t.ts, model: t.model, promptVersion: t.promptVersion, appVersion: t.appVersion, outcome: outcomeOf(t), labels: t.labels ?? [] },
  input: { messages: t.request?.messages ?? [], params: t.params ?? {} } });

// Only safe characters in the file name, so a hand-edited job cannot point outside the cases folder (T9 grade N11).
const safe = (s) => String(s ?? '').replace(/[^\w.-]/g, '_').replace(/^\.+$/, '_');
export const caseFile = (dir, t) => join(dir, `${safe(t.job)}--${safe(t.id)}.json`);

const exists = (file) => access(file).then(() => true, () => false);

export const promoteTrace = async (req, res, ctx, id) => {
  const t = (await ctx.traces.list()).find((x) => x.id === id);
  if (!t) return sendJson(res, 404, { error: `unknown trace ${id}` });
  const file = caseFile(ctx.casesDir, t);
  if (await exists(file)) return sendJson(res, 200, { ok: true, existed: true, file });
  await mkdir(ctx.casesDir, { recursive: true });
  await writeFile(file, `${JSON.stringify(caseOf(t, new Date().toISOString()), null, 2)}\n`);
  return sendJson(res, 200, { ok: true, existed: false, file });
};

