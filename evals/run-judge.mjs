// Judge pass (I/O, T10): the first repeat of every passing schedule/breakdown run is scored by the other model through
// the gateway (job eval.judge, traced under the run's traceId + "_judge"). Stops with the runner's spend cap.
import { buildJudgeMessages, parseJudge, judgeable, JUDGE_VERSION } from './judge.mjs';
import { judgeFor } from './lib/plan.mjs';
import { runPool } from './lib/pool.mjs';
import { totalsOf } from './lib/totals.mjs';

const judgeOne = (gateway, cases, records) => async (r) => {
  const c = cases.find((x) => x.id === r.caseId);
  const judge = judgeFor(r.model);
  const traceId = `${r.traceId}_judge`;
  const res = await gateway.call({ job: 'eval.judge', model: judge, messages: buildJudgeMessages(c, r.answer), json: true, traceId,
    parentId: r.calls.at(-1)?.id ?? null, promptVersion: JUDGE_VERSION });
  const { cost, ms } = totalsOf(records(), traceId);
  return { suite: r.suite, caseId: r.caseId, model: r.model, judge, promptVersion: JUDGE_VERSION, traceId, status: res.status, ...parseJudge(r.suite, res.ok ? res.json : null), cost, ms };
};

export const judgeRuns = async ({ rows, cases, gateway, records, stop, concurrency }) => {
  const todo = rows.filter((r) => r.repeat === 0 && r.final && judgeable(r.suite) && r.answer);
  return (await runPool(todo, concurrency, judgeOne(gateway, cases, records), stop)).filter(Boolean);
};
