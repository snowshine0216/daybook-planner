// Read-only task closure gate. Run from the repository root.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { canClose } from './completion.mjs';
import { buildVerdict, journeysForTask } from './verdict.mjs';

const read = path => readFileSync(path, 'utf8');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const [task, id] = process.argv.slice(2);
const requireProof = (ok, message) => { if (!ok) throw new Error(message); };
const root = 'verification/runs/' + id;
const json = file => JSON.parse(read(root + '/' + file));
const map = read('verification/feature-map.md');
const ids = journeysForTask(map);
const known = () => ['tasks/plan.md', 'tasks/plan-scheduling-v2.md', 'verification/corrections.md']
  .some(path => read(path).split('\n').some(line => line.startsWith('| ' + task + ' |')));

const checkEvidence = run => {
  const checks = Object.fromEntries(ids.map(j => [j, json(j + '/checks.json')]));
  const proof = buildVerdict(run.steps, checks, { grep: run.grep }, ids);
  requireProof(proof.verdict === 'PASS', 'Missing or failing steps or checks');
  for (const j of ids) {
    requireProof(run.journeys[j]?.ok && run.journeys[j].checks === checks[j].length, 'Inconsistent ' + j);
    requireProof(readdirSync(root + '/' + j).some(name => name.endsWith('.png')), 'Missing screenshots for ' + j);
  }
  const stats = json('playwright.json').stats;
  requireProof(stats.expected === ids.length && !stats.skipped && !stats.flaky && !stats.unexpected, 'Incomplete browser run');
  for (const step of ['rules', 'unit', 'e2e']) requireProof(read(root + '/' + step + '.log').trim(), 'Missing log ' + step);
};

const complete = () => {
  requireProof(/^[A-Z0-9-]+$/.test(task) && known() && /^\d{8}T\d{6}Z$/.test(id), 'Expected known task and run ID');
  const dirty = git('status', '--porcelain', '--', '.', ':!verification/runs', ':!verification/verdicts');
  requireProof(!dirty, 'Commit implementation changes and verify the clean revision');
  const run = json('verdict.json');
  checkEvidence(run);
  const grade = read('verification/verdicts/' + task + '.md');
  requireProof(canClose(run, grade, task, id, git('rev-parse', 'HEAD')), 'Verification or independent grade missing, stale or failed');
  console.log('PASS', task, id, run.commit);
};

try { complete(); } catch (error) { console.error('BLOCKED', error.message); process.exitCode = 1; }
