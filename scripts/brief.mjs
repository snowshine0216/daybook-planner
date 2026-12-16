// npm run brief -- --kind morning|evening|weekly [--force] [--model <id>] [--at <ISO time>]
// Writes the brief for the current period into the data dir (DAYBOOK_DATA_DIR or data/), through the gateway (traced; replayed
// when DAYBOOK_LLM_REPLAY is set). Once per period: a second run skips unless --force. Exit 1 when the written part was left out.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createFsStore } from '../server/store-fs.mjs';
import { createTraceStore } from '../server/traces.mjs';
import { createGateway } from '../server/llm.mjs';
import { createRegistry, replayEnv } from '../server/providers.mjs';
import { loadReplay, replayFetch } from '../server/replay.mjs';
import { KINDS, briefId, STALE_MS } from '../js/lib/briefs.js';
import { runBrief } from '../js/lib/brief-run.js';
import { roadmapCtx } from '../js/app/roadmap-actions.js';

const ROOT = new URL('..', import.meta.url).pathname;
const NAMES = ['items', 'notes', 'goals', 'pursuits', 'milestones', 'weekTargets', 'availability', 'briefs'];
const TITLE = { morning: 'Morning brief', evening: 'Evening summary', weekly: 'Sunday check-in' };
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };

const gatewayFor = (dir) => {
  const traces = createTraceStore({ dir });
  const registry = createRegistry(process.env);
  const sha = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() || 'unknown';
  const replay = process.env.DAYBOOK_LLM_REPLAY;
  const mode = replay ? { env: replayEnv(registry, process.env), fetchFn: replayFetch(loadReplay(replay)), appVersion: `cli-replay:${sha}` } : { env: process.env, appVersion: `cli:git:${sha}` };
  return { traces, gateway: createGateway({ registry, traces, prices: JSON.parse(readFileSync(join(ROOT, 'config/prices.json'), 'utf8')), ...mode }) };
};

const taken = (b, nowMs) => Boolean(b) && !(b.status === 'pending' && nowMs - Date.parse(b.startedAt) > STALE_MS);
const report = (r) => [`${TITLE[r.kind]} for ${r.period} (${r.model}, trace ${r.traceId})`, ...r.facts.goals.map((g) => `  ${g.title}: ${g.pace}`),
  r.text ? `\n${r.text}` : `\nThe written part was left out: ${r.checks.problems[0]}`, ...(r.proposal ? [`\nProposal: ${r.proposal.summary} (apply it on the Day view)`] : [])].join('\n');

const main = async () => {
  const kind = flag('--kind');
  if (!KINDS.includes(kind)) { console.error('usage: npm run brief -- --kind morning|evening|weekly [--force] [--model <id>] [--at <ISO time>]'); return 2; }
  const at = flag('--at') ? new Date(flag('--at')) : new Date();
  const [today, nowHour, now] = [at.toLocaleDateString('sv-SE'), at.getHours(), at.toISOString()];
  const dir = process.env.DAYBOOK_DATA_DIR ?? join(ROOT, 'data');
  const store = createFsStore({ dir, today: () => today });
  const data = Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await store.list(n)])));
  const existing = data.briefs.find((b) => b.id === briefId(kind, today));
  if (taken(existing, at.getTime()) && !args.includes('--force')) { console.log(`${TITLE[kind]} for ${existing.period} is already written (${existing.status}). Use --force to write it again.`); return 0; }
  const { traces, gateway } = gatewayFor(dir);
  const s = { ...data, today, nowHour };
  const record = await runBrief({ kind, data: s, ctx: roadmapCtx(s), model: flag('--model') ?? 'deepseek-flash', now, startedAt: now, traceId: `pl_brief-cli-${randomUUID().slice(0, 8)}`,
    call: (job, body) => gateway.call({ job, ...body }), outcome: (id, o) => traces.update(id, 'outcome', o) });
  await store.put('briefs', record);
  console.log(report(record));
  return record.text ? 0 : 1;
};

process.exitCode = await main();
