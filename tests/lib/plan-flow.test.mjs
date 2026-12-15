// Plan flow (T5): propose → validate → one repair → greedy fallback, with spans and outcomes for the trace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, buildScheduleInput, proposalToItems, DEFAULT_TEMPLATE } from '../../js/lib/plan-flow.js';
import { validateSchedule, llmViolations } from '../../js/lib/schedule.js';
import { greedySchedule } from '../../js/lib/greedy.js';
import * as F from './schedule.fixtures.mjs';

const answer = (json, extra = {}) => ({ ok: true, status: 'ok', json, id: `tr_${Math.random().toString(36).slice(2, 7)}`, ms: 900, ...extra });
const fakeCall = (replies) => {
  const seen = [];
  return { seen, call: async (job, body) => { seen.push({ job, body }); return replies[seen.length - 1]; } };
};
const clock = () => { const t = { v: 0 }; return () => (t.v += 5); };
const run = (replies, input = F.CASE_A) => { const f = fakeCall(replies); return arrange({ input, model: 'deepseek-flash', call: f.call, clock: clock(), traceId: 'pl_t' }).then((r) => ({ ...r, seen: f.seen })); };

test('a valid first answer is used as is: one call, one validate span, outcome ok', async () => {
  const r = await run([answer(F.GOOD_A)]);
  assert.equal(r.source, 'llm');
  assert.deepEqual(r.proposal.blocks, F.GOOD_A.blocks);
  assert.deepEqual(r.seen.map((s) => [s.job, s.body.traceId, s.body.json]), [['schedule.propose', 'pl_t', true]]);
  assert.deepEqual(r.spans.map((s) => s.name), ['schedule.validate']);
  assert.deepEqual(r.outcomes.map((o) => o.outcome.validator.ok), [true]);
  assert.deepEqual(r.violations, []);
});

test('a broken answer gets exactly one repair round, linked by parentId; a fixed repair is used', async () => {
  const r = await run([answer(F.BAD_QWEN_D, { id: 'tr_1' }), answer(greedySchedule(F.CASE_D), { id: 'tr_2' })], F.CASE_D);
  assert.equal(r.source, 'repaired');
  assert.deepEqual(r.seen.map((s) => [s.job, s.body.parentId ?? null]), [['schedule.propose', null], ['schedule.repair', 'tr_1']]);
  assert.deepEqual(r.outcomes.filter((o) => o.outcome.validator).map((o) => [o.id, o.outcome.validator.codes]), [['tr_1', ['daily_cap']], ['tr_2', []]]);
  assert.deepEqual(llmViolations(validateSchedule(F.CASE_D, r.proposal)), []);
});

test('still broken after the repair → the rule-based fallback, which passes the validator', async () => {
  const r = await run([answer(F.BAD_QWEN_D), answer(F.BAD_QWEN_D)], F.CASE_D);
  assert.equal(r.source, 'fallback');
  assert.deepEqual(r.spans.map((s) => s.name), ['schedule.validate', 'schedule.repair', 'schedule.validate', 'schedule.fallback']);
  assert.deepEqual(llmViolations(r.violations), []);
});

test('a failed call (timeout) skips the repair and falls back; garbage JSON counts as a shape violation', async () => {
  const t = await run([{ ok: false, status: 'timeout', error: 'timed out', id: 'tr_9', ms: 60000 }]);
  assert.deepEqual([t.source, t.seen.length, t.calls[0].status], ['fallback', 1, 'timeout']);
  const g = await run([answer({ nope: 1 }), answer(F.GOOD_A)]);
  assert.deepEqual([g.source, g.outcomes[0].outcome.validator.codes], ['repaired', ['shape']]);
});

test('input errors are not sent to the LLM at all', async () => {
  const r = await run([answer(F.GOOD_A)], { ...F.CASE_A, dailyCapHours: 0 });
  assert.deepEqual([r.source, r.seen.length], ['input', 0]);
  assert.ok(r.violations.every((v) => v.code === 'input'));
});

test('buildScheduleInput: 7 days from today, busy = dated items, today clipped to after now, remaining effort net of planned', () => {
  const pursuits = [{ id: 'p1', title: 'DDIA', status: 'active', effortHours: 6, deadline: '2026-12-22', minSession: 1, maxSession: 2, prerequisites: [] }];
  const items = [
    { id: 'i1', title: 'Dinner', date: '2026-12-17', slot: 19, hours: 2, status: 'open' },
    { id: 'i2', title: 'DDIA', pursuitId: 'p1', date: '2026-12-18', slot: 19, hours: 2, status: 'open' },
    { id: 'i3', title: 'DDIA', pursuitId: 'p1', date: '2026-12-15', slot: 19, hours: 1, status: 'done' },
    { id: 'i4', title: 'Later', date: '2026-12-30', slot: 9, hours: 1, status: 'open' },
  ];
  const input = buildScheduleInput({ today: '2026-12-16', nowHour: 18, pursuits, items });
  assert.deepEqual([input.start, input.days, input.dailyCapHours], ['2026-12-16', 7, DEFAULT_TEMPLATE.dailyCapHours]);
  assert.deepEqual(input.busy.map((b) => b.title), ['Dinner', 'DDIA']);
  assert.deepEqual(input.overrides['2026-12-16'], [[19, 22]]);
  assert.equal(input.pursuits[0].effortHours, 3);
  assert.deepEqual(buildScheduleInput({ today: '2026-12-16', nowHour: 21, pursuits, items }).overrides['2026-12-16'], []);
});

test('buildScheduleInput takes a per-day template (byDay) and user overrides; today is still clipped', () => {
  const byDay = { 0: [], 1: [], 2: [], 3: [[6, 9], [20, 22]], 4: [[7, 8]], 5: [], 6: [] };
  const input = buildScheduleInput({ today: '2026-12-16', nowHour: 6, pursuits: [], items: [], template: { byDay, dailyCapHours: 2 }, overrides: { '2026-12-18': [[9, 10]] }, pins: [] });
  assert.deepEqual(input.availability, { byDay });
  assert.deepEqual(input.overrides, { '2026-12-18': [[9, 10]], '2026-12-16': [[7, 9], [20, 22]] });
  assert.equal(input.dailyCapHours, 2);
});

test('proposalToItems keeps a hand-pinned block pinned on the task item', () => {
  const items = proposalToItems({ blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2, pinned: true }] }, [], 'now', () => 'i', 'plan');
  assert.equal(items[0].pinned, true);
});

test('proposalToItems makes linked task items (pursuitId, planId) titled after the pursuit', () => {
  const pursuits = [{ id: 'p1', title: 'DDIA ch.1-3' }];
  const ids = { n: 0 };
  const items = proposalToItems({ blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2 }] }, pursuits, '2026-12-16T02:00:00.000Z', () => `item-${(ids.n += 1)}`, 'plan-1');
  assert.deepEqual(items.map((i) => [i.id, i.title, i.date, i.slot, i.hours, i.category, i.pursuitId, i.planId, i.status]),
    [['item-1', 'DDIA ch.1-3', '2026-12-16', 19, 2, 'growth', 'p1', 'plan-1', 'open']]);
});

