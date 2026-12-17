import { execFileSync } from 'node:child_process';
import { inspectTip, read, keyPath, head } from './gate-git.mjs';
import { pushTargets, requireProof } from './gate-policy.mjs';

const check = () => {
  if (process.argv[2] === 'ci') {
    requireProof(process.env.DAYBOOK_GRADE_PUBLIC_KEY, 'GitHub verification key is not configured');
    const grade = inspectTip(head(), process.env.DAYBOOK_GRADE_PUBLIC_KEY);
    console.log('Authenticated grade', grade);
    return;
  }
  for (const sha of pushTargets(read(0))) {
    const { task, id } = inspectTip(sha, read(keyPath + '.pub'));
    execFileSync(process.execPath, ['scripts/complete.mjs', task, id], { stdio: 'inherit' });
  }
};

try { check(); } catch (error) { console.error('BLOCKED', error.message); process.exitCode = 1; }
