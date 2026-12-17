// Fast feedback loop (C03, G3): rules + optional checkJs typecheck + unit tests.
// Never writes closure evidence and cannot substitute for `npm run verify` or `npm run gate`.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const tscBin = join(ROOT, 'node_modules/.bin/tsc');

const runStep = (name, cmd, args, env = {}) => {
  const t0 = Date.now();
  const res = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });
  const ms = Date.now() - t0;
  console.log(`${res.status === 0 ? 'ok  ' : 'FAIL'} fast:${name} (${ms}ms)`);
  return res.status === 0;
};

const tStart = Date.now();
const steps = [
  ['rules', process.execPath, ['scripts/check-rules.mjs']],
  ...(existsSync(join(ROOT, 'tsconfig.json')) && existsSync(tscBin) ? [['typecheck', tscBin, ['--noEmit']]] : []),
  ['unit', process.execPath, ['--test', 'tests/**/*.test.mjs'], { TZ: 'UTC' }],
];
const ok = steps.every((s) => runStep(...s));
console.log(`check:fast ${ok ? 'PASS' : 'FAIL'} (${Date.now() - tStart}ms) — FAST CHECK ONLY (cannot close a task; run npm run gate -- TASK)`);
process.exit(ok ? 0 : 1);
