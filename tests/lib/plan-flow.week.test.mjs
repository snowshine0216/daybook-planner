// T5 grade fixes in the plan flow: planned hours count toward the cap (B1), a pursuit due after the horizon asks only for its
// share (S2), passed blocks are not "planned" (N6), repair span (S5), non-JSON answers get a repair (S6), honest fallback (S7, N3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, buildScheduleInput } from '../../js/lib/plan-flow.js';
import { overduePursuits } from '../../js/lib/pursuits.js';
import * as F from './schedule.fixtures.mjs';

const P = (id, extra) => ({ id, title: id, status: 'active', effortHours: 6, deadline: '2026-12-22', minSession: 1, maxSession: 2, prerequisites: [], ...extra });
const linked = (id, date, slot, hours, extra = {}) => ({ id, title: 'x', pursuitId: 'p1', date, slot, hours, status: 'open', ...extra });

test('linked blocks in the horizon become planned hours per date; today counts every block, done or passed (B1, N6, T5 NS2)', () => {
  const items = [linked('a', '2026-12-18', 19, 2), linked('b', '2026-12-16', 7, 1), linked('c', '2026-12-16', 19, 1), linked('d', '2026-12-17', 19, 1, { status: 'done' })];
  const input = buildScheduleInput({ today: '2026-12-16', nowHour: 10, pursuits: [P('p1')], items });
  assert.deepEqual(input.planned, { '2026-12-18': 2, '2026-12-16': 2 });
  assert.equal(input.pursuits[0].effortHours, 6 - 1 - 3, 'a passed open block is still to do (N6)');
});

test('a pursuit due after the horizon asks for its even-pace share this week; the rest is laterHours (S2)', () => {
  const input = buildScheduleInput({ today: '2026-12-16', pursuits: [P('far', { effortHours: 40, deadline: '2027-02-28' }), P('near')], items: [] });
  const far = input.pursuits.find((p) => p.id === 'far');
  assert.deepEqual([far.effortHours, far.laterHours], [Math.ceil((40 * 7) / 75), 40 - Math.ceil((40 * 7) / 75)]);
  assert.equal(input.pursuits.find((p) => p.id === 'near').laterHours, undefined);
});

test('overduePursuits lists active pursuits past their deadline with hours left (S3)', () => {
  const list = overduePursuits([P('late', { deadline: '2026-12-12', title: 'Overdue book' }), P('ok'), P('done', { deadline: '2026-12-01', status: 'done' })], [], '2026-12-16');
  assert.deepEqual(list.map((p) => [p.id, p.title, p.remaining]), [['late', 'Overdue book', 6]]);
});

const call = (replies) => { const seen = []; return { seen, fn: async (job, body) => { seen.push({ job, body }); return replies[seen.length - 1]; } }; };
const go = (replies, input = F.CASE_D) => { const c = call(replies); const t = { v: 0 }; return arrange({ input, model: 'm', call: c.fn, clock: () => (t.v += 5), traceId: 'pl' }).then((r) => ({ ...r, seen: c.seen })); };

test('a repair writes a schedule.repair span with the codes sent; outcomes link the repair and mark the fallback (S5, N3)', async () => {
  const r = await go([{ ok: true, status: 'ok', json: F.BAD_QWEN_D, id: 'tr_1' }, { ok: true, status: 'ok', json: F.BAD_QWEN_D, id: 'tr_2' }]);
  const repair = r.spans.find((s) => s.name === 'schedule.repair');
  assert.deepEqual([repair.kind, repair.parentId, repair.result.codes], ['det', 'tr_1', ['daily_cap']]);
  assert.deepEqual(r.outcomes.filter((o) => o.outcome.repairedBy).map((o) => [o.id, o.outcome.repairedBy]), [['tr_1', 'tr_2']]);
  assert.deepEqual(r.outcomes.filter((o) => o.outcome.fallback).map((o) => o.id), ['tr_2']);
  assert.equal(r.reason, 'broke_rules');
});

test('an answer that is not JSON gets the repair round, with the text it sent (S6)', async () => {
  const r = await go([{ ok: false, status: 'json_invalid', text: 'Sure! Here is a plan', id: 'tr_1' }, { ok: true, status: 'ok', json: { blocks: [], unscheduled: [] }, id: 'tr_2' }], F.CASE_A);
  assert.deepEqual(r.seen.map((s) => s.job), ['schedule.propose', 'schedule.repair']);
  assert.match(JSON.stringify(r.seen[1].body.messages), /Sure! Here is a plan/);
  assert.deepEqual(r.outcomes[0], { id: 'tr_1', outcome: { validator: { ok: false, codes: ['shape'] } } });
});

test('when the model never answered, the fallback says so (S7); a failed call still gets a validator outcome (N3)', async () => {
  const r = await go([{ ok: false, status: 'timeout', id: 'tr_9' }], F.CASE_A);
  assert.deepEqual([r.source, r.reason], ['fallback', 'no_answer']);
  assert.deepEqual(r.outcomes.find((o) => o.outcome.validator)?.outcome.validator, { ok: false, codes: ['timeout'] });
});

test('with week targets, a pursuit asks for this week’s target (minus hours already in this week) + next week pro rata (T7)', () => {
  const targets = [{ weekKey: '2026-W51', pursuitId: 'p1', hours: 4 }, { weekKey: '2026-W52', pursuitId: 'p1', hours: 4 }];
  const base = { today: '2026-12-16', nowHour: 10, pursuits: [P('p1', { effortHours: 8, deadline: '2026-12-25' })], weekTargets: targets };
  const fresh = buildScheduleInput({ ...base, items: [] }).pursuits[0];
  assert.deepEqual([fresh.effortHours, fresh.laterHours], [6, 2]);
  const after = buildScheduleInput({ ...base, items: [linked('x', '2026-12-15', 19, 1, { status: 'done' })] }).pursuits[0];
  assert.deepEqual([after.effortHours, after.laterHours], [5, 2]);
});

test('T5 NS2: pursuit hours already done today count toward today\'s cap', () => {
  const items = [linked('m', '2026-12-16', 8, 2, { status: 'done' })];
  const input = buildScheduleInput({ today: '2026-12-16', nowHour: 10, pursuits: [P('p1')], items });
  assert.deepEqual(input.planned, { '2026-12-16': 2 });
});

test('T5 NS1: a second arrange in the same 7 days does not ask again for a share already planned', () => {
  const far = P('p1', { effortHours: 40, deadline: '2027-02-28' });
  const first = buildScheduleInput({ today: '2026-12-16', nowHour: 10, pursuits: [far], items: [] }).pursuits[0].effortHours;
  const planned = [linked('a', '2026-12-17', 19, 2), linked('b', '2026-12-19', 9, first - 2)];
  const again = buildScheduleInput({ today: '2026-12-16', nowHour: 10, pursuits: [far], items: planned });
  assert.deepEqual(again.pursuits, [], 'nothing more to place this week');
  const half = buildScheduleInput({ today: '2026-12-16', nowHour: 10, pursuits: [far], items: [planned[0]] });
  assert.equal(half.pursuits[0].effortHours, first - 2);
});

test('T5 NS1: with week targets, hours already planned in the horizon count against the ask too', () => {
  const p = P('p1', { effortHours: 40, deadline: '2027-02-28' });
  const weekTargets = [{ pursuitId: 'p1', weekKey: '2026-W51', hours: 5 }, { pursuitId: 'p1', weekKey: '2026-W52', hours: 0 }];
  const ask = (items) => buildScheduleInput({ today: '2026-12-16', nowHour: 10, pursuits: [p], items, weekTargets }).pursuits[0]?.effortHours ?? 0;
  assert.equal(ask([]), 5);
  assert.equal(ask([linked('a', '2026-12-18', 19, 2)]), 3);
});
