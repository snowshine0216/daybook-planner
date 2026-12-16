// Daybook local server (I/O shell). Binds to 127.0.0.1 only. Data API (T1), LLM gateway + traces (T2).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { resolveStatic, contentType } from './static.mjs';
import { createFsStore } from './store-fs.mjs';
import { handleData } from './data-api.mjs';
import { handleSettings } from './settings-api.mjs';
import { handlePlan } from './plan-api.mjs';
import { send, sendJson, requestAllowed } from './http.mjs';
import { createTraceStore } from './traces.mjs';
import { createGateway } from './llm.mjs';
import { createRegistry, replayEnv } from './providers.mjs';
import { loadReplay, replayFetch } from './replay.mjs';
import { handleLlm } from './llm-api.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const localDay = () => new Date().toLocaleDateString('sv-SE');

const serveStatic = async (req, res) => {
  const file = resolveStatic(ROOT, req.url);
  const body = file ? await readFile(file).catch(() => null) : null;
  return body ? send(res, 200, body, contentType(file)) : send(res, 404, 'not found');
};

const PRICES = () => JSON.parse(readFileSync(join(ROOT, 'config/prices.json'), 'utf8'));
const appVersion = () => spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() || null;

// DAYBOOK_LLM_REPLAY=<file> answers from a recording (journeys, demos); traces are still written.
const llmContext = (dataDir, casesDir, { registry, env = process.env, fetchFn } = {}) => {
  const traces = createTraceStore({ dir: dataDir });
  const reg = registry ?? createRegistry(env);
  const replay = env.DAYBOOK_LLM_REPLAY;
  const live = { env, fetchFn, appVersion: `git:${appVersion()}` };
  const mode = replay ? { env: replayEnv(reg, env), fetchFn: replayFetch(loadReplay(replay)), appVersion: `replay:${appVersion()}` } : live;
  const prices = PRICES();
  return { traces, prices, configuredEnv: env, casesDir, env: mode.env, registry: reg, gateway: createGateway({ registry: reg, traces, prices, ...mode }) };
};

const router = (store, llm, port) => (req, res) => {
  if (!requestAllowed(req.headers, port())) return sendJson(res, 403, { error: 'host not allowed' });
  const path = req.url.split('?')[0];
  if (path === '/api/health') return sendJson(res, 200, { ok: true, store: 'server' });
  if (path.startsWith('/api/settings/')) return handleSettings(req, res, { ...llm, store });
  if (path.startsWith('/api/data/')) return handleData(req, res, store);
  if (path.startsWith('/api/plan/')) return handlePlan(req, res, store);
  if (path.startsWith('/api/llm/') || path.startsWith('/api/traces')) return handleLlm(req, res, { ...llm, store });
  if (path.startsWith('/api/')) return sendJson(res, 404, { error: 'unknown api route' });
  return serveStatic(req, res);
};

// Promoted eval cases (T9) default to evals/cases/from-traces (gitignored: they hold your prompts); DAYBOOK_CASES_DIR overrides.
const CASES_DIR = process.env.DAYBOOK_CASES_DIR ?? join(ROOT, 'evals/cases/from-traces');
export const startServer = ({ port = 4317, dataDir = join(ROOT, 'data'), today = localDay, llm, casesDir = CASES_DIR } = {}) => new Promise((resolve) => {
  const box = {};
  const route = router(createFsStore({ dir: dataDir, today }), llmContext(dataDir, casesDir, llm), () => box.server.address().port);
  const server = createServer((req, res) => Promise.resolve().then(() => route(req, res)).catch((e) => sendJson(res, 500, { error: e.message })));
  box.server = server;
  server.listen(port, '127.0.0.1', () => resolve(server));
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const dataDir = process.env.DAYBOOK_DATA_DIR ?? join(ROOT, 'data');
  startServer({ port: Number(process.env.DAYBOOK_PORT ?? 4317), dataDir })
    .then((s) => console.log(`Daybook on http://127.0.0.1:${s.address().port} (data: ${dataDir})`));
}
