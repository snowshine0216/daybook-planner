// Calibration re-judge (Snow 2026-12-16, binary): unlabelled files get the current yes/no questions and a fresh judge answer;
// a file Snow labelled is never touched. Replay only, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname;
const reply = (answer) => ({ choices: [{ message: { content: JSON.stringify(answer) } }], usage: { prompt_tokens: 900, completion_tokens: 60 } });
const OLD = { id: 'breakdown-b01-one-goal-qwen3.8-flash', suite: 'breakdown', caseId: 'b01-one-goal', model: 'qwen3.8-flash', howTo: 'Score 1-5',
  rubric: { ordering: 'old' }, task: { roadmap: 'r' }, answer: { goals: [] }, human: null };
const DONE = { ...OLD, id: 'breakdown-b02-x-deepseek-flash', caseId: 'b02-x', human: { answers: { order: true } } };

test('re-judge rewrites unlabelled files to the yes/no questions, writes current-judge answers with cost, leaves labelled files alone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-rejudge-'));
  const cal = join(dir, 'cal');
  mkdirSync(cal);
  writeFileSync(join(cal, `${OLD.id}.json`), JSON.stringify(OLD));
  writeFileSync(join(cal, `${DONE.id}.json`), JSON.stringify(DONE));
  writeFileSync(join(dir, 'replay.json'), JSON.stringify({ entries: [{ match: '- order: Yes if', body: reply({ answers: { order: 'yes', checkable: 'no', covers: 'yes', accept: 'no' }, reason: 'vague' }) }] }));
  const r = spawnSync(process.execPath, ['evals/rejudge-calibration.mjs', '--dir', cal], { cwd: ROOT, encoding: 'utf8',
    env: { ...process.env, DAYBOOK_LLM_REPLAY: join(dir, 'replay.json'), DAYBOOK_DATA_DIR: join(dir, 'data') } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const label = JSON.parse(readFileSync(join(cal, `${OLD.id}.json`), 'utf8'));
  assert.deepEqual(Object.keys(label.rubric), ['order', 'checkable', 'covers', 'accept']);
  assert.deepEqual([label.human, label.answer, label.task], [null, OLD.answer, OLD.task]);
  assert.match(label.howTo, /true \(yes\) or false \(no\)/);
  const judge = JSON.parse(readFileSync(join(cal, 'judge', `${OLD.id}.json`), 'utf8'));
  assert.deepEqual([judge.model, judge.promptVersion, judge.ok, judge.answers], ['deepseek-flash', 'judge@3', true, { order: true, checkable: false, covers: true, accept: false }]);
  assert.ok(judge.cost > 0, 'cost comes from the trace');
  assert.deepEqual(JSON.parse(readFileSync(join(cal, `${DONE.id}.json`), 'utf8')), DONE);
  assert.equal(existsSync(join(cal, 'judge', `${DONE.id}.json`)), false);
});
