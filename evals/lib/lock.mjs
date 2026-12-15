// Gold lock (T10, SPEC §7): sha256 of every case file. The runner refuses to grade against cases that differ from the lock,
// so gold cannot drift silently; changing gold is an "ask first" step and its own commit.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');
// Cases promoted from traces (evals/cases/from-traces, gitignored) hold personal prompts and get gold separately: not locked.
const NOT_GOLD = new Set(['from-traces']);
export const caseFiles = (casesDir) => readdirSync(casesDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !NOT_GOLD.has(d.name))
  .flatMap((d) => readdirSync(join(casesDir, d.name)).filter((f) => f.endsWith('.json')).map((f) => join(casesDir, d.name, f))).sort();

export const lockOf = (root, casesDir) => ({ algorithm: 'sha256',
  files: Object.fromEntries(caseFiles(casesDir).map((f) => [relative(root, f), sha256(readFileSync(f, 'utf8'))])) });

// → [] when every case matches the lock, else one sentence per changed, added or missing file.
export const lockProblems = (root, casesDir, lockFile) => {
  if (!existsSync(lockFile)) return [`${relative(root, lockFile)} is missing`];
  const want = JSON.parse(readFileSync(lockFile, 'utf8')).files;
  const have = lockOf(root, casesDir).files;
  return [...new Set([...Object.keys(want), ...Object.keys(have)])].sort().flatMap((f) => (!(f in have) ? [`${f} is missing`]
    : !(f in want) ? [`${f} is not in the lock`] : want[f] !== have[f] ? [`${f} changed since the lock`] : []));
};
