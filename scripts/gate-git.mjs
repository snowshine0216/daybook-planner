import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gradeDetails, requireProof, signedBody, criteriaForTask } from './gate-policy.mjs';
import { journeysForTask } from './verdict.mjs';

export const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
export const read = path => readFileSync(path, 'utf8');
export const keyPath = join(git('rev-parse', '--git-common-dir'), 'daybook-grade.pem');
export const gradePath = task => 'verification/verdicts/' + task + '.md';
export const ids = journeysForTask(read('verification/feature-map.md'));
export const head = () => git('rev-parse', 'HEAD');
export const taskCriteria = task => criteriaForTask(read('tasks/plan.md'), task);

export const knownTask = task => {
  const plans = ['tasks/plan.md', 'tasks/plan-scheduling-v2.md', 'verification/corrections.md'];
  requireProof(/^[A-Z0-9-]+$/.test(task) && plans.some(path => read(path).split('\n')
    .some(line => line.startsWith('| ' + task + ' |'))), 'Expected a registered task ID');
};

export const inspectTip = (sha, publicKey) => {
  requireProof(sha === head(), 'Push the currently checked out, graded commit only');
  const parents = git('show', '-s', '--format=%P', sha).split(' ');
  requireProof(parents.length === 1 && parents[0], 'No single implementation parent');
  const files = git('diff', '--no-renames', '--name-only', parents[0], sha).split('\n');
  requireProof(files.length === 1 && /^verification\/verdicts\/[A-Z0-9-]+\.md$/.test(files[0]), 'Run npm run gate -- TASK before pushing');
  const grade = signedBody(git('show', sha + ':' + files[0]) + '\n', publicKey);
  const taskMatch = /^Task: ([A-Z0-9-]+)$/m.exec(grade);
  const criteria = taskMatch ? taskCriteria(taskMatch[1]) : [];
  const result = gradeDetails({ files, parents, grade, ids, criteria });
  knownTask(result.task);
  return result;
};
