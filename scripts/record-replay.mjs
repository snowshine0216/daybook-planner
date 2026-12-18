// Record one live answer through the real gateway (so it is traced) as a replay entry for journeys.
// Usage: node scripts/record-replay.mjs <name>   reads verification/journeys/replay/<name>.source.mjs
// ({job, model, messages, match, promptVersion}) and writes <name>.json next to it. Env: provider keys (FACTS.md).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createGateway } from '../server/llm.mjs';
import { createRegistry } from '../server/providers.mjs';
import { createTraceStore } from '../server/traces.mjs';
import { validateReplayEntry } from '../server/replay.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const name = process.argv[2];
if (!/^[\w-]+$/.test(name ?? '')) { console.error('usage: node scripts/record-replay.mjs <name>'); process.exit(2); }
const dir = join(ROOT, 'verification/journeys/replay');
const src = await import(join(dir, `${name}.source.mjs`));
const prices = JSON.parse(readFileSync(join(ROOT, 'config/prices.json'), 'utf8'));
const gw = createGateway({ registry: createRegistry(process.env), env: process.env, traces: createTraceStore({ dir: join(ROOT, 'data') }), prices, appVersion: `record:${name}` });
const r = await gw.call({ job: src.job, model: src.model, messages: src.messages, json: true, promptVersion: src.promptVersion });
if (!r.ok) { console.error(`${r.status}: ${r.error}`); process.exit(1); }
const body = { choices: [{ message: { content: r.text }, finish_reason: 'stop' }], usage: r.usageRaw };
const entry = validateReplayEntry({ match: src.match, job: src.job, model: src.model, promptVersion: src.promptVersion, recordedAt: new Date().toISOString(), traceId: r.traceId, callId: r.id, ms: r.ms, body });
writeFileSync(join(dir, `${name}.json`), `${JSON.stringify({ entries: [entry] }, null, 2)}\n`);
console.log(`recorded ${name}: ${src.model} ${r.ms}ms → verification/journeys/replay/${name}.json`);
console.log(r.text);
