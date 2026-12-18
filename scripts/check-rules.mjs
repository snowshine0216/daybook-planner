// I/O shell for scripts/rules.mjs. Usage: node scripts/check-rules.mjs [--write-baseline]
// The baseline lists violations in code imported before T0; it may only shrink (new entries need Snow's OK).
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { checkFile, checkRoot, compareBaseline, violationKey } from './rules.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['.git', 'node_modules', 'data', 'prototype', 'test-results', 'playwright-report']);
const BASELINE = join(ROOT, 'scripts/rules-baseline.json');

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (SKIP.has(e.name) || (e.name === 'runs' && dir.endsWith('verification'))) return [];
  const full = join(dir, e.name);
  // Project skill aliases point to directories already visited at their canonical paths.
  if (e.isSymbolicLink() && statSync(full).isDirectory()) return [];
  return e.isDirectory() ? walk(full) : [relative(ROOT, full)];
});

const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const files = walk(ROOT);
const agentsPath = join(ROOT, 'AGENTS.md');
const executedRules = new Set();
const record = (name) => executedRules.add(name);
const violations = [
  ...files.flatMap((path) => checkFile({ path, text: read(path), record })),
  ...checkRoot({ record, rootFiles: readdirSync(ROOT), agents: existsSync(agentsPath) ? read('AGENTS.md') : null }),
];

if (process.argv.includes('--write-baseline')) {
  writeFileSync(BASELINE, `${JSON.stringify([...new Set(violations.map(violationKey))].sort(), null, 2)}\n`);
  console.log(`baseline written: ${violations.length} entries`);
  process.exit(0);
}

const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : [];
const { fresh, stale } = compareBaseline(violations, baseline);
stale.forEach((k) => console.log(`stale baseline entry (fixed, remove it): ${k}`));
fresh.forEach((x) => console.log(`FAIL ${x.rule} ${x.file}:${x.line} ${x.name} — ${x.detail}`));
console.log(`check-rules: ${files.length} files, ${fresh.length} new violation(s), ${baseline.length} baselined, ${stale.length} stale`);
if (!fresh.length && !stale.length && process.env.DAYBOOK_RULE_RESULTS) {
  writeFileSync(process.env.DAYBOOK_RULE_RESULTS, JSON.stringify([...executedRules]), { flag: 'wx' });
}
process.exit(fresh.length || stale.length ? 1 : 0);
