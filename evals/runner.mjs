// Eval runner (I/O shell, T10, SPEC §7): `npm run eval -- --suite <name|all> --models qwen,deepseek[,qwen-nothink] --repeats 3`.
// Gold lock first; every call goes through the app's gateway (traced, job eval.*); cost comes from those trace records;
// a spend cap stops new runs. Writes evals/results/<date>/results.json + report.md, and calibration picks for Snow.
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createTraceStore } from '../server/traces.mjs';
import { createGateway } from '../server/llm.mjs';
import { createRegistry, replayEnv } from '../server/providers.mjs';
import { loadReplay, replayFetch } from '../server/replay.mjs';
import { lockProblems, graderProblems } from './lib/lock.mjs';
import { planOf, jobsOf } from './lib/plan.mjs';
import { runPool } from './lib/pool.mjs';
import { totalsOf, spentOf } from './lib/totals.mjs';
import { runCase } from './flows.mjs';
import { judgeRuns } from './run-judge.mjs';
import { loadCases, resultsDir, writeJson } from './lib/files.mjs';
import { writeReport } from './write-report.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const OPTIONS = { suite: { type: 'string' }, models: { type: 'string' }, repeats: { type: 'string' }, 'max-cny': { type: 'string' },
  concurrency: { type: 'string' }, cases: { type: 'string' }, 'no-judge': { type: 'boolean' }, 'report-only': { type: 'string' }, out: { type: 'string' }, 'allow-grader-change': { type: 'boolean' } };

// The trace store, teed: the runner reads cost from the very records it wrote, without re-reading the day files.
const teeTraces = (dir) => {
  const store = createTraceStore({ dir });
  const seen = { records: [] };
  return { store: { ...store, append: (r, at) => { seen.records = [...seen.records, r]; return store.append(r, at); } }, records: () => seen.records };
};

const gatewayFor = (env, traces) => {
  const registry = createRegistry(env);
  const prices = JSON.parse(readFileSync(join(ROOT, 'config/prices.json'), 'utf8'));
  const sha = git('rev-parse', '--short', 'HEAD') || 'unknown';
  const replay = env.DAYBOOK_LLM_REPLAY;
  const mode = replay ? { env: replayEnv(registry, env), fetchFn: replayFetch(loadReplay(replay)), appVersion: `eval-replay:${sha}` } : { env, appVersion: `eval:git:${sha}` };
  return createGateway({ registry, traces, prices, ...mode });
};

const runOne = (gateway, records) => async ({ c, model, repeat, traceId }) => {
  const base = { suite: c.suite, caseId: c.id, tags: c.tags ?? [], model, repeat, traceId };
  const out = await runCase(c, model, gateway.call, traceId).catch((e) => ({ raw: false, final: false, source: 'error', fallback: false, calls: [], problems: [`runner: ${e.message}`] }));
  const row = { ...base, ...out, ...totalsOf(records(), traceId) };
  console.log(`${row.final ? 'PASS' : 'FAIL'} ${c.suite}/${c.id} ${model} r${repeat + 1} ${(row.ms / 1000).toFixed(1)}s ${row.cost === null ? '¥?' : `¥${row.cost.toFixed(4)}`}`);
  return row;
};

const meta = (plan, extra) => ({ date: new Date().toLocaleDateString('sv-SE'), commit: git('rev-parse', '--short', 'HEAD'), dirty: Boolean(git('status', '--porcelain', '--', 'js', 'server', 'config', 'evals/flows.mjs', 'evals/judge.mjs', 'evals/lib', 'evals/graders', 'evals/cases')),
  gold: 'ok', models: plan.models, suites: plan.suites, repeats: plan.repeats, maxCny: plan.maxCny, replay: Boolean(process.env.DAYBOOK_LLM_REPLAY), ...extra });

const run = async (plan, out, graders) => {
  const t0 = Date.now();
  const tee = teeTraces(process.env.DAYBOOK_DATA_DIR ?? join(ROOT, 'data'));
  const gateway = gatewayFor(process.env, tee.store);
  const jobs = jobsOf(plan, loadCases(join(ROOT, 'evals/cases')), new Date().toISOString().replace(/\D/g, '').slice(0, 14));
  const spent = () => spentOf(tee.records().filter((r) => r.type === 'trace').map((t) => ({ cost: t.cost?.amount })));
  const rows = (await runPool(jobs, plan.concurrency, runOne(gateway, tee.records), () => spent() >= plan.maxCny)).filter(Boolean);
  const judged = plan.judge ? await judgeRuns({ rows, cases: jobs.map((j) => j.c), gateway, records: tee.records, stop: () => spent() >= plan.maxCny, concurrency: plan.concurrency }) : [];
  const m = meta(plan, { graders, planned: jobs.length, ran: rows.length, stopped: rows.length < jobs.length, spentCny: spent(), wallMs: Date.now() - t0 });
  writeJson(join(out, 'results.json'), { meta: m, rows, judged });
  return writeReport(ROOT, out, jobs.map((j) => j.c));
};

const main = async () => {
  const { values } = parseArgs({ options: OPTIONS, allowPositionals: false });
  if (values['report-only']) return writeReport(ROOT, values['report-only'], loadCases(join(ROOT, 'evals/cases')));
  const plan = planOf({ ...values, judge: !values['no-judge'] });
  if (plan.error) { console.error(plan.error); process.exitCode = 1; return null; }
  const gold = lockProblems(ROOT, join(ROOT, 'evals/cases'), join(ROOT, 'evals/gold.lock'));
  if (gold.length) { console.error(`Gold lock: ${gold.join('; ')}. Changing gold is an ask-first step with its own commit.`); process.exitCode = 2; return null; }
  const changed = graderProblems(ROOT, join(ROOT, 'evals/gold.lock'));
  if (changed.length && !values['allow-grader-change']) {
    console.error(`Grader lock: ${changed.join('; ')}. Review the change, re-lock with \`node evals/make-cases.mjs --lock-only\` in its own commit, or pass --allow-grader-change (stated in the report).`);
    process.exitCode = 2;
    return null;
  }
  const graders = changed.length ? `CHANGED since the lock (${changed.map((x) => x.split(' ')[0]).join(', ')})` : 'locked';
  return run(plan, values.out ?? resultsDir(join(ROOT, 'evals/results'), new Date().toLocaleDateString('sv-SE')), graders);
};

main().then((dir) => dir && console.log(`Report: ${dir}/report.md`));
