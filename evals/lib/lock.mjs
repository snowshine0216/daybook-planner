// Gold lock (T10, SPEC §7): sha256 of every case file. The runner refuses to grade against cases that differ from the lock,
// so gold cannot drift silently; changing gold is an "ask first" step and its own commit.
// Grader lock (T10 grade S1): sha256 of the graders and every module they import (app validators included). The runner
// refuses a run on changed grader code until it is re-locked (`node evals/make-cases.mjs --lock-only`) in its own commit.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');
// Cases promoted from traces (evals/cases/from-traces, gitignored) hold personal prompts and get gold separately: not locked.
const NOT_GOLD = new Set(['from-traces']);
export const caseFiles = (casesDir) => readdirSync(casesDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !NOT_GOLD.has(d.name))
  .flatMap((d) => readdirSync(join(casesDir, d.name)).filter((f) => f.endsWith('.json')).map((f) => join(casesDir, d.name, f))).sort();

const hashes = (root, files) => Object.fromEntries(files.map((f) => [relative(root, f), sha256(readFileSync(f, 'utf8'))]));
export const lockOf = (root, casesDir) => ({ algorithm: 'sha256', files: hashes(root, caseFiles(casesDir)), graders: graderLockOf(root) });

// Relative imports only (the graders use node: built-ins and repo modules).
const IMPORT = /(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;
const importsOf = (file) => [...readFileSync(file, 'utf8').matchAll(IMPORT)].map((m) => resolve(dirname(file), m[1]));
const closure = (files, seen) => files.reduce((acc, f) => (acc.has(f) ? acc : closure(importsOf(f), new Set([...acc, f]))), seen);
export const graderFiles = (root) => {
  const dir = join(root, 'evals/graders');
  return [...closure(readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => join(dir, f)), new Set())].sort();
};
export const graderLockOf = (root) => hashes(root, graderFiles(root));

const diff = (want, have, what) => [...new Set([...Object.keys(want), ...Object.keys(have)])].sort().flatMap((f) => (!(f in have) ? [`${f}${what} is missing`]
  : !(f in want) ? [`${f}${what} is not in the lock`] : want[f] !== have[f] ? [`${f}${what} changed since the lock`] : []));

// → [] when every case matches the lock, else one sentence per changed, added or missing file.
export const lockProblems = (root, casesDir, lockFile) => {
  if (!existsSync(lockFile)) return [`${relative(root, lockFile)} is missing`];
  return diff(JSON.parse(readFileSync(lockFile, 'utf8')).files, hashes(root, caseFiles(casesDir)), '');
};

export const graderProblems = (root, lockFile) => {
  const want = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')).graders : null;
  return want ? diff(want, graderLockOf(root), ' (grader code)') : ['the lock has no grader section'];
};
