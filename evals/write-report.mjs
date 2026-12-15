// results.json → report.md (I/O, T10). Also writes the calibration picks for Snow once, from a live run only, and
// recomputes judge-human agreement from the calibration files as they are now (`--report-only <dir>` after labelling).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { metricsOf, topProblems } from './lib/metrics.mjs';
import { judgeSummary, agreement, judgeTask } from './judge.mjs';
import { calibrationPicks, calibrationFile } from './lib/calibration.mjs';
import { loadCalibration, writeJson, writeText } from './lib/files.mjs';
import { reportOf } from './lib/report.mjs';

const answerOf = (rows, j) => rows.find((r) => r.caseId === j.caseId && r.model === j.model && r.repeat === 0)?.answer ?? null;

const writePicks = (calDir, res, cases) => {
  if (res.meta.replay) return;
  const judged = res.judged.map((j) => ({ ...j, answer: answerOf(res.rows, j) }));
  calibrationPicks(judged, loadCalibration(calDir)).forEach((j) => {
    const c = cases.find((x) => x.id === j.caseId);
    const file = calibrationFile(j, judgeTask(c));
    writeJson(join(calDir, `${file.id}.json`), file);
  });
};

export const writeReport = (root, dir, cases) => {
  const res = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'));
  const calDir = join(root, 'evals/calibration');
  writePicks(calDir, res, cases);
  const md = reportOf({ meta: res.meta, metrics: metricsOf(res.rows), top: topProblems(res.rows), judged: judgeSummary(res.judged), calib: agreement(loadCalibration(calDir)) });
  writeText(join(dir, 'report.md'), md);
  return dir;
};
