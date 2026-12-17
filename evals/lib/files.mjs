// Eval file I/O (T10): cases, calibration files, results directory. Calibration and results hold only synthetic cases
// and model answers to them, so they are committed; promoted trace cases are not read here.
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUITES } from './plan.mjs';

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
const jsonFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => join(dir, f)) : []);

export const loadCases = (casesDir) => SUITES.flatMap((s) => jsonFiles(join(casesDir, s)).map(readJson));
export const loadCalibration = (dir) => jsonFiles(dir).map(readJson);

// evals/results/<date>, or <date>-2, -3 … when a run already wrote that day.
export const resultsDir = (root, date) => {
  const base = join(root, date);
  if (!existsSync(base)) return base;
  const n = Array.from({ length: 98 }, (_, i) => i + 2).find((i) => !existsSync(`${base}-${i}`));
  return `${base}-${n}`;
};

export const writeJson = (file, value) => {
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};
export const writeText = (file, text) => {
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, text);
};
