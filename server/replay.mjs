// Replay provider for journeys and demos: answers from a recorded file instead of the network.
// The gateway is unchanged, so every replayed call still writes a real trace (appVersion "replay:...").
// Recording: {"entries": [{"match": "substring of the request body", "body": {OpenAI-style envelope}, "status": 200}]}
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { validateReplayBody } from './replay-schema.mjs';

const TOP_KEYS = new Set(['entries']);
const ENTRY_KEYS = new Set(['match', 'job', 'model', 'promptVersion', 'recordedAt', 'traceId', 'callId', 'ms', 'status', 'body', 'crafted']);
const SENSITIVE_RE = /\bsk-[a-zA-Z0-9]{10,}\b|PRIVATE_CANARY|SECRET_TOKEN_CANARY/;

export const validateReplayEntry = (entry) => {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('replay entry must be an object');
  for (const k of Object.keys(entry)) if (!ENTRY_KEYS.has(k)) throw new Error(`unknown replay field: ${k}`);
  if (typeof entry.match !== 'string' || !entry.match) throw new Error('replay entry requires non-empty match string');
  if (!entry.body || typeof entry.body !== 'object') throw new Error('replay entry requires body object');
  if (SENSITIVE_RE.test(JSON.stringify(entry))) throw new Error('sensitive payload detected in replay entry');
  validateReplayBody(entry.body);
  return entry;
};

export const parseReplayFile = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('replay file must be an object');
  for (const k of Object.keys(raw)) if (!TOP_KEYS.has(k)) throw new Error(`unknown replay file field: ${k}`);
  if (!Array.isArray(raw.entries)) throw new Error('replay file requires entries array');
  return raw.entries.map(validateReplayEntry);
};

const entriesOf = (file) => parseReplayFile(JSON.parse(readFileSync(file, 'utf8')));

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
