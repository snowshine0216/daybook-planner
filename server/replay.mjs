// Replay provider for journeys and demos: answers from a recorded file instead of the network.
// The gateway is unchanged, so every replayed call still writes a real trace (appVersion "replay:...").
// Recording: {"entries": [{"match": "substring of the request body", "body": {OpenAI-style envelope}, "status": 200}]}
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const entriesOf = (file) => JSON.parse(readFileSync(file, 'utf8')).entries ?? [];

// A file, or a folder whose *.json recordings are read in name order.
export const loadReplay = (path) => (statSync(path).isDirectory()
  ? readdirSync(path).filter((f) => f.endsWith('.json')).sort().flatMap((f) => entriesOf(join(path, f)))
  : entriesOf(path));

const json = (status, payload) => new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });

export const replayFetch = (entries) => async (url, init = {}) => {
  const body = String(init.body ?? '');
  const hit = entries.find((e) => body.includes(e.match));
  return hit ? json(hit.status ?? 200, hit.body) : json(404, { error: { message: 'no replay entry matches this request' } });
};
