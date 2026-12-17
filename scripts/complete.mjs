// Read-only task closure gate. Run from the repository root.
import { git, head, inspectTip, keyPath, gradePath, knownTask, ids } from './gate-git.mjs';
import { gradeDetails, signedBody, requireProof } from './gate-policy.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { canClose } from './completion.mjs';
import { buildVerdict } from './verdict.mjs';

const read = path => readFileSync(path, 'utf8');
const [task, id] = process.argv.slice(2);
const root = 'verification/runs/' + id;
const json = file => JSON.parse(read(root + '/' + file));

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
  knownTask(task);
  requireProof(/^\d{8}T\d{6}Z$/.test(id), 'Expected known task and run ID');
  const dirty = git('status', '--porcelain', '--', '.', ':!verification/runs', ':!' + gradePath(task));
  requireProof(!dirty, 'Commit implementation changes and verify the clean revision');
  const run = json('verdict.json');
  checkEvidence(run);
  const key = read(keyPath + '.pub');
  const grade = signedBody(read(gradePath(task)), key);
  const candidate = head() === run.commit ? head() : inspectTip(head(), key).commit;
  if (head() !== run.commit) requireProof(!git('status', '--porcelain', '--', gradePath(task)), 'Grade changed');
  gradeDetails({ files: [gradePath(task)], parents: [candidate], grade, ids });
  requireProof(canClose(run, grade, task, id, candidate), 'Verification or independent grade missing, stale or failed');
  console.log('PASS', task, id, run.commit);
};

try { complete(); } catch (error) { console.error('BLOCKED', error.message); process.exitCode = 1; }
