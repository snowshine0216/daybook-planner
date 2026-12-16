// results.json → report.md (I/O, T10). Also writes the calibration picks for Snow once, from a live run only, and
// recomputes judge-human agreement from the calibration files as they are now (`--report-only <dir>` after labelling).
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { metricsOf, topProblems } from './lib/metrics.mjs';
import { judgeSummary, agreement, judgeTask } from './judge.mjs';
import { calibrationPicks, calibrationFiles, withJudge } from './lib/calibration.mjs';
import { bandSummary } from './lib/bands.mjs';
import { loadCalibration, writeJson, writeText } from './lib/files.mjs';
import { reportOf } from './lib/report.mjs';

const answerOf = (rows, j) => rows.find((r) => r.caseId === j.caseId && r.model === j.model && r.repeat === 0)?.answer ?? null;

// Picks come only from a live run saved under evals/results (T10 grade N2: a run aimed at a temp dir writes nothing here).
const writePicks = (calDir, res, cases, official) => {
  if (res.meta.replay || !official) return;
  const judged = res.judged.map((j) => ({ ...j, answer: answerOf(res.rows, j) }));
  calibrationPicks(judged, loadCalibration(calDir)).forEach((j) => {
    const c = cases.find((x) => x.id === j.caseId);
    const { label, judge } = calibrationFiles(j, judgeTask(c));
    writeJson(join(calDir, `${label.id}.json`), label);
    writeJson(join(calDir, 'judge', `${judge.id}.json`), judge);
  });
};

export const writeReport = (root, dir, cases) => {
  const res = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'));
  const calDir = join(root, 'evals/calibration');
  writePicks(calDir, res, cases, resolve(dir).startsWith(join(root, 'evals/results')));
  const calib = agreement(withJudge(loadCalibration(calDir), loadCalibration(join(calDir, 'judge'))));
  const prices = JSON.parse(readFileSync(join(root, 'config/prices.json'), 'utf8'));
  const renderedBy = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
  const md = reportOf({ meta: { ...res.meta, renderedBy }, metrics: metricsOf(res.rows), top: topProblems(res.rows), judged: judgeSummary(res.judged),
    calib, bands: bandSummary(res.rows, prices), legacyJudged: res.judged.filter((j) => j.scores && !j.answers).length });
  writeText(join(dir, 'report.md'), md);
  return dir;
};
