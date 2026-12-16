// Eval gateway (I/O, T10): the app's own gateway over a teed trace store, live or replayed (DAYBOOK_LLM_REPLAY).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createTraceStore } from '../../server/traces.mjs';
import { createGateway } from '../../server/llm.mjs';
import { createRegistry, replayEnv } from '../../server/providers.mjs';
import { loadReplay, replayFetch } from '../../server/replay.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout.trim();

// The trace store, teed: the runner reads cost from the very records it wrote, without re-reading the day files.
export const teeTraces = (dir) => {
  const store = createTraceStore({ dir });
  const seen = { records: [] };
  return { store: { ...store, append: (r, at) => { seen.records = [...seen.records, r]; return store.append(r, at); } }, records: () => seen.records };
};

export const gatewayFor = (env, traces) => {
  const registry = createRegistry(env);
  const prices = JSON.parse(readFileSync(join(ROOT, 'config/prices.json'), 'utf8'));
  const sha = git('rev-parse', '--short', 'HEAD') || 'unknown';
  const replay = env.DAYBOOK_LLM_REPLAY;
  const mode = replay ? { env: replayEnv(registry, env), fetchFn: replayFetch(loadReplay(replay)), appVersion: `eval-replay:${sha}` } : { env, appVersion: `eval:git:${sha}` };
  return createGateway({ registry, traces, prices, ...mode });
};
