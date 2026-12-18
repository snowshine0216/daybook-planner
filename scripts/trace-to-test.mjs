// CLI: npm run trace:to-test -- <TRACE_ID> [--trace-dir <dir>] [--out-dir <dir>]
// Derives a sanitized, deduplicated regression fixture from a local trace without touching evals/gold or providers.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { foldTraces } from '../js/lib/traces.js';
import { isIncidentCaptureEnabled, sanitizeScheduleIncident, promoteDaybookIncident } from './incident-trace.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const arg = (flag) => { const i = process.argv.indexOf(flag); return i > 0 ? process.argv[i + 1] : null; };

const parseLine = (line) => {
  try { return JSON.parse(line); } catch { throw new Error('corrupt_trace_jsonl'); }
};

const safeReason = (error) => {
  const msg = error instanceof Error ? error.message : '';
  const direct = ['corrupt_trace_jsonl', 'invalid_response_json', 'invalid_request_json'];
  if (direct.includes(msg)) return msg;
  if (/ambiguous trace ID/i.test(msg)) return 'ambiguous_trace_id';
  if (/not a schedule trace/i.test(msg)) return 'not_a_schedule_trace';
  if (/validator outcome/i.test(msg)) return 'missing_validator_outcome';
  if (/replayable schedule proposal/i.test(msg)) return 'unreplayable_proposal';
  if (/evals\/gold/i.test(msg)) return 'reserved_destination';
  if (/existing incident fixture differs/i.test(msg)) return 'conflicting_fixture';
  return 'invalid_incident';
};

const findTrace = (dir, traceId) => {
  if (!existsSync(dir)) return null;
  const records = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort().flatMap((file) =>
    readFileSync(join(dir, file), 'utf8').split('\n').filter(Boolean).map(parseLine));
  const matches = foldTraces(records).filter((rec) => rec.id === traceId || rec.traceId === traceId);
  if (matches.length > 1) throw new Error('ambiguous trace ID: use the call ID');
  return matches[0] ?? null;
};

const run = () => {
  if (!isIncidentCaptureEnabled(process.env)) { console.log('DISABLED: DAYBOOK_INCIDENT_CAPTURE=0'); return 0; }
  const traceId = process.argv[2];
  if (!traceId || traceId.startsWith('--')) { console.error('usage: npm run trace:to-test -- <TRACE_ID> [--trace-dir dir] [--out-dir dir]'); return 2; }
  const traceDir = resolve(arg('--trace-dir') ?? join(ROOT, 'data/traces'));
  const outDir = resolve(arg('--out-dir') ?? join(ROOT, 'verification/incidents'));
  const raw = findTrace(traceDir, traceId);
  if (!raw) { console.error('ERROR: trace_not_found'); return 1; }
  const res = promoteDaybookIncident(sanitizeScheduleIncident(raw), outDir);
  console.log(JSON.stringify(res));
  return 0;
};

const main = () => {
  try { return run(); } catch (error) { console.error(`ERROR: ${safeReason(error)}`); return 1; }
};

process.exitCode = main();
