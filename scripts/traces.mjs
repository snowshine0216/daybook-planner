// npm run traces -- [--since 7d|YYYY-MM-DD] [--report] [--export out.jsonl]
// Reads data/traces (or DAYBOOK_DATA_DIR) and prints a cost and latency summary; --export writes the folded traces as JSONL.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTraceStore } from '../server/traces.mjs';
import { traceReport, sinceDate } from '../js/lib/trace-report.js';
import { traceDay } from '../js/lib/traces.js';

const ROOT = new URL('..', import.meta.url).pathname;
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const today = traceDay(new Date().toISOString());
const from = sinceDate(flag('--since'), today);
const store = createTraceStore({ dir: process.env.DAYBOOK_DATA_DIR ?? join(ROOT, 'data') });
const list = await store.list({ from, to: today });
const out = flag('--export');
if (out) { writeFileSync(out, list.map((t) => `${JSON.stringify(t)}\n`).join('')); console.log(`wrote ${list.length} traces to ${out}`); }
if (args.includes('--report') || !out) console.log(traceReport(list, today, from));
