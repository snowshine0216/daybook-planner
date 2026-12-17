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
import { KINDS, briefId, briefRefusal, pendingBrief, isLocked, stampOf } from '../js/lib/briefs.js';
import { settingsPatch } from '../js/lib/settings.js';
import { runBrief } from '../js/lib/brief-run.js';
import { roadmapCtx } from '../js/lib/plan-ctx.js';

const ROOT = new URL('..', import.meta.url).pathname;
const NAMES = ['items', 'notes', 'goals', 'pursuits', 'milestones', 'weekTargets', 'availability', 'briefs', 'settings'];
const TITLE = { morning: 'Morning brief', evening: 'Evening summary', weekly: 'Sunday check-in' };
const args = process.argv.slice(2);
// A check-in holding the undo of applied blocks is never rewritten, even with --force (T14 D5, D7).
const LOCKED = { applied: 'its proposal was applied, so it is kept (with its undo). Undo it in the app first.',
  applying: 'its Apply was interrupted, so it is kept. Finish it with Apply or Undo on its card in the app.',
  undoing: 'its Undo was interrupted, so it is kept. Finish it with Undo on its card in the app.' };
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };

const gatewayFor = (dir) => {
  const traces = createTraceStore({ dir });
  const registry = createRegistry(process.env);
  const sha = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() || 'unknown';
  const replay = process.env.DAYBOOK_LLM_REPLAY;
  const mode = replay ? { env: replayEnv(registry, process.env), fetchFn: replayFetch(loadReplay(replay)), appVersion: `cli-replay:${sha}` } : { env: process.env, appVersion: `cli:git:${sha}` };
  return { traces, gateway: createGateway({ registry, traces, prices: JSON.parse(readFileSync(join(ROOT, 'config/prices.json'), 'utf8')), ...mode }) };
};

const report = (r) => [`${TITLE[r.kind]} for ${r.period} (${r.model}, trace ${r.traceId})`, ...r.facts.goals.map((g) => `  ${g.title}: ${g.pace}`),
  r.text ? `\n${r.text}` : `\nThe written part was left out: ${r.checks.problems[0]}`, ...(r.proposal ? [`\nProposal: ${r.proposal.summary} (apply it on the Day view)`] : [])].join('\n');

// Claim the period like a tab does (a conditional write), then write the brief only if nobody changed it since.
const claimAndRun = async (store, s, kind, now) => {
  const model = flag('--model') ?? settingsPatch(s.settings).briefModel;
  const pending = { ...pendingBrief(kind, s.today, now, model), rev: randomUUID() };
  const claimed = await store.put('briefs', pending, { ifUpdated: stampOf(s.briefs.find((b) => b.id === pending.id)) }).then(() => true, (e) => { if (e.code === 'CONFLICT') return false; throw e; });
  if (!claimed) return null;
  const { traces, gateway } = gatewayFor(store.dir);
  const record = await runBrief({ kind, data: s, ctx: roadmapCtx(s), model, now, startedAt: now, traceId: `pl_brief-cli-${randomUUID().slice(0, 8)}`,
    call: (job, body) => gateway.call({ job, ...body }), outcome: (id, o) => traces.update(id, 'outcome', o) });
  return store.put('briefs', { ...record, rev: randomUUID() }, { ifUpdated: pending.rev }).then(() => record, (e) => { if (e.code === 'CONFLICT') return null; throw e; });
};

const main = async () => {
  const kind = flag('--kind');
  if (!KINDS.includes(kind)) { console.error('usage: npm run brief -- --kind morning|evening|weekly [--force] [--model <id>] [--at <ISO time>]'); return 2; }
  const at = flag('--at') ? new Date(flag('--at')) : new Date();
  const s = { today: at.toLocaleDateString('sv-SE'), nowHour: at.getHours() };
  const dir = process.env.DAYBOOK_DATA_DIR ?? join(ROOT, 'data');
  const store = { ...createFsStore({ dir, today: () => s.today }), dir };
  const data = { ...s, ...Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await store.list(n)]))) };
  const locked = data.briefs.find((b) => b.id === briefId(kind, s.today));
  if (isLocked(locked)) { console.log(`${TITLE[kind]}: ${LOCKED[locked.proposal.status]}`); return 0; }
  const refusal = briefRefusal(kind, data.briefs, { ...s, nowMs: at.getTime() }, data.settings);
  if (refusal && !args.includes('--force')) { console.log(`${TITLE[kind]} for ${briefId(kind, s.today).split(':')[1]}: ${refusal}. Use --force to write it anyway.`); return 0; }
  const record = await claimAndRun(store, data, kind, at.toISOString());
  if (!record) { console.log(`${TITLE[kind]}: another tab or run is writing it right now; nothing written.`); return 0; }
  console.log(report(record));
  return record.text ? 0 : 1;
};

process.exitCode = await main();
