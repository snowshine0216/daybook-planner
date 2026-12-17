// Trace store (I/O): append-only JSONL, one file per local day in data/traces/.
// Outcome/label updates go into the same day file as their trace, so date-range reads always see them.
// Spans record the deterministic steps of a pipeline (validate, repair prompt, fallback, user review).
import { appendFile, mkdir, readdir, readFile, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { foldTraces, traceDay } from '../js/lib/traces.js';

const parseLines = (text) => text.split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });

export const createTraceStore = ({ dir, offsetHours = 8, now = () => new Date().toISOString() }) => {
  const root = join(dir, 'traces');
  const tail = { p: Promise.resolve() };
  const append = (record, at = record.ts ?? now()) => {
    const run = tail.p.catch(() => {}).then(async () => {
      await mkdir(root, { recursive: true });
      await appendFile(join(root, `${traceDay(at, offsetHours)}.jsonl`), `${JSON.stringify(record)}\n`);
    });
    tail.p = run;
    return run;
  };
  const files = async ({ from = '0000-00-00', to = '9999-99-99' } = {}) => (await readdir(root).catch(() => []))
    .filter((f) => f.endsWith('.jsonl') && f.slice(0, 10) >= from && f.slice(0, 10) <= to).sort();
  const records = async (range) => {
    await tail.p.catch(() => {});
    const texts = await Promise.all((await files(range)).map((f) => readFile(join(root, f), 'utf8')));
    return texts.flatMap(parseLines);
  };
  const list = async (range) => foldTraces(await records(range));
  const update = async (id, type, payload) => {
    const trace = (await records()).find((r) => r.type === 'trace' && r.id === id);
    if (!trace) return false;
    await append(type === 'labels' ? { type, id, labels: payload } : { type: 'outcome', id, outcome: payload }, trace.ts);
    return true;
  };
  // Server-owned fields are set here, never taken from the caller.
  const span = ({ at = now(), traceId, parentId = null, name, kind = 'det', totalMs = null, result = null }) =>
    append({ type: 'span', spanId: `sp_${randomUUID()}`, traceId, parentId, ts: at, name, kind, totalMs, result }, at);
  const spans = async (traceId) => (await records()).filter((r) => r.type === 'span' && r.traceId === traceId);
  const bytes = async () => {
    await tail.p.catch(() => {});
    const sizes = await Promise.all((await files()).map((f) => stat(join(root, f)).then((s) => s.size, (e) => { if (e.code === 'ENOENT') return 0; throw e; })));
    return sizes.reduce((sum, size) => sum + size, 0);
  };
  const clear = () => {
    const run = tail.p.catch(() => {}).then(async () => {
      await Promise.all((await files()).map((f) => unlink(join(root, f))));
    });
    tail.p = run;
    return run;
  };
  return { append, list, update, span, spans, files, bytes, clear };
};
