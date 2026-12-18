// Read-only task closure gate. Run from the repository root.
import { git, head, inspectTip, keyPath, gradePath, knownTask, ids, taskCriteria } from './gate-git.mjs';
import { gradeDetails, signedBody, requireProof, checkCriteriaSteps, requiredStepLogs, checkTaskTests } from './gate-policy.mjs';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { canClose } from './completion.mjs';
import { buildVerdict } from './verdict.mjs';
import { parseCorrectionIds, verifyCorrections } from './corrections.mjs';

const read = path => readFileSync(path, 'utf8');
const [task, id] = process.argv.slice(2);
const root = 'verification/runs/' + id;
const json = file => JSON.parse(read(root + '/' + file));

const checkCorrections = run => {
  requireProof(existsSync(root + '/unit-results.json'), 'Missing unit-results.json for correction proof');
  const res = verifyCorrections({
    ledgerIds: parseCorrectionIds(read('verification/corrections.md')),
    registry: JSON.parse(read('verification/correction-checks.json')),
    unitResults: json('unit-results.json'),
    verdict: run,
    executedRules: json('rule-results.json'),
    rulesPassed: run.steps?.some(s => s.name === 'rules' && s.ok),
  });
  requireProof(res.ok, 'Unverified corrections: ' + res.problems.join('; '));
};

const checkEvidence = (run, criteria) => {
  requireProof(run.mode === 'full', 'Fast check cannot substitute for full verification');
  const expected = requiredStepLogs(criteria);
  requireProof(run.steps.length === expected.length && expected.every(name =>
    run.steps.filter(s => s.name === name && s.ok === true).length === 1), 'Incomplete or duplicate steps');
  const checks = Object.fromEntries(ids.map(j => [j, json(j + '/checks.json')]));
  const proof = buildVerdict(run.steps, checks, { grep: run.grep, mode: run.mode }, ids);
  requireProof(proof.verdict === 'PASS', 'Missing or failing steps or checks');
  checkCriteriaSteps(criteria, run.steps);
  for (const j of ids) {
    requireProof(run.journeys[j]?.ok === true && run.journeys[j].checks === checks[j].length, 'Inconsistent ' + j);
    requireProof(readdirSync(root + '/' + j).some(name => name.endsWith('.png')), 'Missing screenshots for ' + j);
  }
  const stats = json('playwright.json').stats;
  requireProof(stats.expected === ids.length && !stats.skipped && !stats.flaky && !stats.unexpected, 'Incomplete browser run');
  for (const step of requiredStepLogs(criteria)) requireProof(existsSync(root + '/' + step + '.log') && read(root + '/' + step + '.log').trim(), 'Missing log ' + step);
  checkTaskTests(task, json('unit-results.json'));
  checkCorrections({ ...run, journeys: proof.journeys });
};

const complete = () => {
  knownTask(task);
  requireProof(/^\d{8}T\d{6}Z$/.test(id), 'Expected known task and run ID');
  const dirty = git('status', '--porcelain', '--', '.', ':!verification/runs', ':!' + gradePath(task));
  requireProof(!dirty, 'Commit implementation changes and verify the clean revision');
  const criteria = taskCriteria(task);
  const run = json('verdict.json');
  checkEvidence(run, criteria);
  const key = read(keyPath + '.pub');
  const grade = signedBody(read(gradePath(task)), key);
  const candidate = head() === run.commit ? head() : inspectTip(head(), key).commit;
  if (head() !== run.commit) requireProof(!git('status', '--porcelain', '--', gradePath(task)), 'Grade changed');
  gradeDetails({ files: [gradePath(task)], parents: [candidate], grade, ids, criteria });
  requireProof(canClose(run, grade, task, id, candidate), 'Verification or independent grade missing, stale or failed');
  console.log('PASS', task, id, run.commit);
};

try { complete(); } catch (error) { console.error('BLOCKED', error.message); process.exitCode = 1; }
