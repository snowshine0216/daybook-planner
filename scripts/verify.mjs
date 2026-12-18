// npm run verify [-- --task T0] [-- --grep J0]: rules → unit → e2e, then verification/runs/<runId>/verdict.json.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildVerdict, journeysForTask } from './verdict.mjs';
import { parseCorrectionIds, verifyCorrections } from './corrections.mjs';
import { checkRegisteredTaskTests } from './gate-policy.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : null; };
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const dirty = git('status', '--porcelain', '--', '.', ':!verification/runs', ':!verification/verdicts') !== '';
const runId = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const runDir = join(ROOT, 'verification/runs', runId);
mkdirSync(join(ROOT, 'verification/runs'), { recursive: true });
mkdirSync(runDir);

const grep = arg('grep');
const task = arg('task');
const map = readFileSync(join(ROOT, 'verification/feature-map.md'), 'utf8');
const required = journeysForTask(map);
const taskJourneys = task ? journeysForTask(map, task) : [];
const unitResultsFile = join(runDir, 'unit-results.json');
const ruleFile = join(runDir, 'rule-results.json');
const STEPS = [
  ['rules', 'node', ['scripts/check-rules.mjs'], { DAYBOOK_RULE_RESULTS: ruleFile }],
  ['typecheck', join(ROOT, 'node_modules/.bin/tsc'), ['--noEmit']],
  ['unit', 'node', [
    '--test', '--test-reporter=spec', '--test-reporter-destination=stdout',
    '--test-reporter=./scripts/test-reporter.mjs', `--test-reporter-destination=${unitResultsFile}`,
    'tests/**/*.test.mjs',
  ], { TZ: 'UTC' }], // same zone as `npm test` (T15 grade D9)
  ['mutate', 'node', ['scripts/mutate.mjs']],
  ['e2e', 'npx', ['playwright', 'test', ...(grep ? ['--grep', grep] : [])]],
];

const runStep = ([name, cmd, args, env = {}]) => {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, RUN_DIR: runDir, ...env } });
  const raw = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  writeFileSync(join(runDir, `${name}.log`), raw.trim() ? raw : (r.status === 0 ? `ok (${name})\n` : ''));
  console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0}ms)`);
  return { name, ok: r.status === 0, ms: Date.now() - t0 };
};

const steps = STEPS.map(runStep);
const journeyChecks = Object.fromEntries(readdirSync(runDir, { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join(runDir, e.name, 'checks.json')))
  .map((e) => [e.name, JSON.parse(readFileSync(join(runDir, e.name, 'checks.json'), 'utf8'))]));
const unitResults = existsSync(unitResultsFile) ? JSON.parse(readFileSync(unitResultsFile, 'utf8')) : [];
const prelim = buildVerdict(steps, journeyChecks, { runId, task, grep }, required);
const corrections = verifyCorrections({
  ledgerIds: parseCorrectionIds(readFileSync(join(ROOT, 'verification/corrections.md'), 'utf8')),
  registry: JSON.parse(readFileSync(join(ROOT, 'verification/correction-checks.json'), 'utf8')),
  unitResults,
  verdict: prelim,
  executedRules: existsSync(ruleFile) ? JSON.parse(readFileSync(ruleFile, 'utf8')) : [],
  rulesPassed: steps.some((s) => s.name === 'rules' && s.ok),
});
const taskTests = checkRegisteredTaskTests(unitResults, task);
const verdict = buildVerdict(steps, journeyChecks, {
  runId, task, taskJourneys, grep, mode: 'full', corrections, taskTests,
  commit: git('rev-parse', 'HEAD'), dirty, at: new Date().toISOString(),
}, required);
writeFileSync(join(runDir, 'verdict.json'), `${JSON.stringify(verdict, null, 2)}\n`);
console.log(`${verdict.verdict} — verification/runs/${runId}/verdict.json${verdict.failed.length ? ` — failed: ${verdict.failed.join(', ')}` : ''}`);
process.exit(verdict.verdict === 'PASS' ? 0 : 1);
