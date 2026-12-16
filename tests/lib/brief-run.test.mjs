// Brief runner (T14): facts → LLM words → checks → one repair → a brief record. The call is injected (app and CLI share it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runBrief } from '../../js/lib/brief-run.js';

const WED = '2026-12-16';
const SUN = '2026-12-20';
const CTX = { today: WED, nowHour: 9, availability: { weekday: [[7, 8], [19, 22]], weekend: [[9, 12], [14, 18]] }, overrides: {}, dailyCapHours: 3 };
const DATA = {
  goals: [{ id: 'g1', kind: 'outcome', title: 'Thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6 }],
  milestones: [{ id: 'm1', goalId: 'g1', month: '2026-12', effortHours: 20 }],
  pursuits: [{ id: 'p1', goalId: 'g1', milestoneId: 'm1', title: 'Write chapter 1', effortHours: 12, deadline: '2027-01-31', minSession: 1, maxSession: 2, prerequisites: [], status: 'active' }],
  weekTargets: [{ weekKey: '2026-W52', pursuitId: 'p1', hours: 4 }],
  items: [{ id: 'a', title: 'Draft intro', date: WED, slot: 19, hours: 2, status: 'open', defers: [], pursuitId: 'p1' }],
  notes: [],
};
const answer = (text, id = 'c1') => ({ ok: true, id, traceId: 'pl_1', ms: 900, json: { text } });
const fakeCall = (answers) => {
  const log = [];
  const queue = [...answers];
  return { log, call: async (job, body) => { log.push({ job, body }); return queue.shift(); } };
};
const run = (kind, answers, ctx = CTX) => {
  const f = fakeCall(answers);
  const outcomes = [];
  const out = runBrief({ kind, data: DATA, ctx, model: 'deepseek-flash', now: '2026-12-16T01:30:00.000Z', traceId: 'pl_1', call: f.call, outcome: (id, o) => outcomes.push({ id, o }) });
  return out.then((record) => ({ record, log: f.log, outcomes }));
};

test('a faithful answer becomes a ready brief with its facts, text, call ids and a passing validator outcome', async () => {
  const { record, log, outcomes } = await run('morning', [answer('Start "Draft intro" at 19:00.')]);
  assert.equal(log.length, 1);
  assert.equal(log[0].job, 'brief.morning');
  assert.equal(log[0].body.promptVersion, 'brief@1');
  assert.equal(log[0].body.json, true);
  assert.equal(record.id, 'morning:2026-12-16');
  assert.equal(record.status, 'ready');
  assert.equal(record.text, 'Start "Draft intro" at 19:00.');
  assert.deepEqual(record.checks, { ok: true, problems: [] });
  assert.equal(record.facts.top[0], 'Draft intro');
  assert.equal(record.callId, 'c1');
  assert.deepEqual(outcomes, [{ id: 'c1', o: { validator: { ok: true, problems: [] } } }]);
});

test('a broken answer gets one repair in the same trace; a good repair is used', async () => {
  const { record, log, outcomes } = await run('morning', [answer('You did 9h!'), answer('Start "Draft intro".', 'c2')]);
  assert.equal(log.length, 2);
  assert.equal(log[1].body.traceId, 'pl_1');
  assert.equal(log[1].body.parentId, 'c1');
  assert.match(log[1].body.messages.at(-1).content, /the number 9 is not in your data/);
  assert.equal(record.text, 'Start "Draft intro".');
  assert.equal(record.repaired, true);
  assert.equal(record.callId, 'c2');
  assert.deepEqual(outcomes.map((x) => [x.id, x.o.validator.ok]), [['c1', false], ['c2', true]]);
});

test('still broken after the repair: the text is kept out, the facts stay, the problems are recorded', async () => {
  const { record } = await run('morning', [answer('You did 9h!'), answer('You did 8h!', 'c2')]);
  assert.equal(record.status, 'ready');
  assert.equal(record.text, null);
  assert.deepEqual(record.checks, { ok: false, problems: ['the number 8 is not in your data'] });
  assert.ok(record.facts.goals.length === 1);
});

test('no answer at all (timeout, no key): no repair, the brief shows the facts and says why', async () => {
  const { record, log } = await run('morning', [{ ok: false, status: 'timeout', id: 'c1', error: 'timed out' }]);
  assert.equal(log.length, 1);
  assert.equal(record.text, null);
  assert.deepEqual(record.checks, { ok: false, problems: ['no answer: timed out'] });
});

test('the Sunday check-in carries next week as a checked proposal and its size in the facts', async () => {
  const { record, log } = await run('weekly', [answer('Next week asks for 4h on "Write chapter 1".')], { ...CTX, today: SUN });
  assert.equal(log[0].job, 'brief.weekly');
  assert.equal(record.id, 'weekly:2026-W51');
  assert.equal(record.proposal.status, 'proposed');
  assert.ok(record.proposal.ops.length > 0 && record.proposal.ops.every((o) => o.op === 'add'));
  assert.equal(record.facts.nextWeek.hours, 4);
  assert.equal(record.checks.ok, true);
});

test('the check-in proposal summary names blocks and hours once (no "next week" twice under the "Next week:" heading)', async () => {
  const { record } = await run('weekly', [answer('Next week asks for 4h on "Write chapter 1".')], { ...CTX, today: SUN });
  assert.match(record.proposal.summary, /^\d+ blocks?, 4h$/);
});
