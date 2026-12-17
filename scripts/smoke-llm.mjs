// Live smoke (T2 evidence): one tiny JSON call per model through the real gateway → one trace each.
// Usage: node scripts/smoke-llm.mjs [model ...]   Env: provider keys (see FACTS.md). Writes verification/smoke/<Beijing day>-llm.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createGateway } from '../server/llm.mjs';
import { createRegistry } from '../server/providers.mjs';
import { createTraceStore } from '../server/traces.mjs';
import { traceDay } from '../js/lib/traces.js';

const ROOT = new URL('..', import.meta.url).pathname;
const dataDir = process.env.DAYBOOK_DATA_DIR ?? join(ROOT, 'data');
const traces = createTraceStore({ dir: dataDir });
const prices = JSON.parse(readFileSync(join(ROOT, 'config/prices.json'), 'utf8'));
const gw = createGateway({ registry: createRegistry(process.env), env: process.env, traces, prices, appVersion: 'smoke' });
const models = process.argv.slice(2).length ? process.argv.slice(2) : ['deepseek-flash', 'qwen3.8-flash', 'qwen-nothink'];
const messages = [{ role: 'system', content: 'Reply with JSON only.' }, { role: 'user', content: 'Return {"ok":true,"sum":2+3} with sum computed.' }];

const results = [];
for (const model of models) {
  const r = await gw.call({ job: 'smoke.json', model, messages, json: true, promptVersion: 'smoke@1' });
  const t = (await traces.list()).find((x) => x.id === r.id);
  results.push({ model, status: r.status, json: r.json, ms: r.ms, traceId: r.id, usage: t?.usage, usageRaw: t?.usageRaw, cost: t?.cost, error: r.error });
  console.log(`${r.status.padEnd(12)} ${model.padEnd(15)} ${String(r.ms).padStart(6)}ms ${JSON.stringify(t?.usage)} ¥${t?.cost?.amount?.toFixed(6)} (${t?.cost?.band})`);
}
const out = join(ROOT, 'verification/smoke');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, `${traceDay(new Date().toISOString())}-llm.json`), `${JSON.stringify(results, null, 2)}\n`);
