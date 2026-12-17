// Targeted mutation runner (C09, D7). Mutates disposable copies only; never edits the checkout.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MUTANTS, applyMutant } from './mutants.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : null; };
const batch = arg('batch');
const DIRS = ['js', 'scripts', 'server', 'tests', 'verification', 'tasks', 'evals', 'config', 'package.json'];

const makeSandbox = () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-mutate-'));
  for (const d of DIRS) if (existsSync(join(ROOT, d))) cpSync(join(ROOT, d), join(dir, d), { recursive: true, filter: (s) => !s.includes('verification/runs') });
  if (existsSync(join(ROOT, 'node_modules'))) symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
  return dir;
};

const runMutant = (sandbox, m) => {
  const target = join(sandbox, m.file);
  const orig = readFileSync(target, 'utf8');
  const t0 = Date.now();
  try {
    writeFileSync(target, applyMutant(orig, m));
    const res = spawnSync(process.execPath, ['--test', ...m.tests], { cwd: sandbox, encoding: 'utf8', env: { ...process.env, TZ: 'UTC' } });
    return { id: m.id, batch: m.batch, killed: res.status !== 0, ms: Date.now() - t0 };
  } finally { writeFileSync(target, orig); }
};

const selected = batch ? MUTANTS.filter((m) => m.batch === batch) : MUTANTS;
const sandbox = makeSandbox();
const t0 = Date.now();
try {
  const results = selected.map((m) => runMutant(sandbox, m));
  for (const r of results) console.log(`${r.killed ? 'KILLED  ' : 'SURVIVED'} [${r.batch}] ${r.id} (${r.ms}ms)`);
  const survived = results.filter((r) => !r.killed);
  console.log(`mutate${batch ? `:${batch}` : ''}: ${results.length - survived.length}/${results.length} killed (${Date.now() - t0}ms)`);
  process.exit(survived.length ? 1 : 0);
} finally { rmSync(sandbox, { recursive: true, force: true }); }
