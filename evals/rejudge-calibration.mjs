// Re-judge the calibration cases with the current judge (I/O; Snow 2026-12-16: binary scoring). For each label file in
// evals/calibration/ that Snow has not labelled yet: rewrite its questions, template and howTo to the current RUBRIC
// (same task and answer), ask the other model again (job eval.judge, traced), and write judge/<id>.json.
// A labelled file is never touched. Usage: node evals/rejudge-calibration.mjs [--dir evals/calibration]
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RUBRIC, JUDGE_VERSION, buildJudgeMessages, parseJudge } from './judge.mjs';
import { HOW_TO } from './lib/calibration.mjs';
import { judgeFor } from './lib/plan.mjs';
import { loadCalibration, writeJson } from './lib/files.mjs';
import { totalsOf } from './lib/totals.mjs';
import { teeTraces, gatewayFor } from './lib/gateway.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const caseOf = (l) => JSON.parse(readFileSync(join(ROOT, 'evals/cases', l.suite, `${l.caseId}.json`), 'utf8'));
const relabel = (l) => ({ ...l, howTo: HOW_TO, rubric: RUBRIC[l.suite], template: Object.fromEntries(Object.keys(RUBRIC[l.suite]).map((k) => [k, null])), human: null });

const rejudge = (gateway, records, stamp) => async (l) => {
  const model = judgeFor(l.model);
  const traceId = `cal_${stamp}_${l.id}`;
  const res = await gateway.call({ job: 'eval.judge', model, messages: buildJudgeMessages(caseOf(l), l.answer), json: true, traceId, promptVersion: JUDGE_VERSION });
  const { answers, reason, ok } = parseJudge(l.suite, res.ok ? res.json : null);
  return { id: l.id, model, promptVersion: JUDGE_VERSION, ok, answers, reason, traceId, cost: totalsOf(records(), traceId).cost };
};

const main = async () => {
  const { values } = parseArgs({ options: { dir: { type: 'string' } } });
  const dir = values.dir ?? join(ROOT, 'evals/calibration');
  const todo = loadCalibration(dir).filter((l) => !l.human);
  const tee = teeTraces(process.env.DAYBOOK_DATA_DIR ?? join(ROOT, 'data'));
  const gateway = gatewayFor(process.env, tee.store);
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const judged = await Promise.all(todo.map(rejudge(gateway, tee.records, stamp)));
  todo.forEach((l, i) => { writeJson(join(dir, `${l.id}.json`), relabel(l)); writeJson(join(dir, 'judge', `${l.id}.json`), judged[i]); });
  judged.forEach((j) => console.log(`${j.ok ? 'ok ' : 'BAD'} ${j.id} ¥${(j.cost ?? 0).toFixed(4)}`));
  if (judged.some((j) => !j.ok)) process.exitCode = 1;
};

main();
