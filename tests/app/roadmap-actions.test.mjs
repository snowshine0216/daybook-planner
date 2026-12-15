// Roadmap actions (T7) with fake deps: breakdown through the gateway client, one repair round, edits with undo,
// accept writes every document (all or nothing) and hands over to the 7-day arrange.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoadmapActions } from '../../js/app/roadmap-actions.js';
import { GOOD, OVER_BUDGET_JAN_MS, TODAY } from '../lib/roadmap.fixtures.mjs';

const answer = (tree, id) => ({ ok: true, status: 'ok', json: { goals: tree.goals, milestones: tree.milestones, pursuits: tree.pursuits.map((p) => ({ ...p, resources: [] })) }, id, ms: 50 });

const harness = (replies, put = async () => true) => {
  const box = { state: { today: TODAY, nowHour: 10, availability: [], planCap: 3, roadmap: null }, calls: [], puts: [], removes: [], toasts: [], outcomes: [], spans: [], after: 0 };
  const n = { id: 0, t: Date.parse('2026-12-16T02:00:00.000Z') };
  const deps = {
    getState: () => box.state, setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (c, d) => { box.puts.push([c, d]); return put(c, d); }, remove: async (c, id) => { box.removes.push([c, id]); return true; },
    toast: (m, undo) => box.toasts.push({ m, undo }), makeId: (p) => `${p}-${(n.id += 1)}`, now: () => new Date((n.t += 1000)).toISOString(), clock: () => 0,
    llm: { call: async (job, body) => { box.calls.push([job, body]); return replies[box.calls.length - 1]; }, outcome: async (id, o) => box.outcomes.push([id, o]), span: async (s) => box.spans.push(s) },
    afterAccept: () => { box.after += 1; },
  };
  return { box, rm: createRoadmapActions(deps) };
};

test('a good breakdown is shown with planned week targets and no violations; one call, validator outcome ok', async () => {
  const { box, rm } = harness([answer(GOOD, 'tr_1')]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  const r = box.state.roadmap;
  assert.deepEqual([r.status, r.violations.length, box.calls.length, box.calls[0][0], box.calls[0][1].promptVersion], ['ready', 0, 1, 'roadmap.breakdown', 'breakdown@1']);
  assert.ok(r.tree.weekTargets.length > 0);
  assert.deepEqual(box.outcomes[0], ['tr_1', { validator: { ok: true, codes: [] } }]);
  assert.ok(box.spans.some((s) => s.name === 'roadmap.validate'));
});

test('a breakdown that breaks a check gets one repair round; still broken → shown with its violations for the user to fix', async () => {
  const { box, rm } = harness([answer(OVER_BUDGET_JAN_MS, 'tr_1'), answer(OVER_BUDGET_JAN_MS, 'tr_2')]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  assert.deepEqual(box.calls.map(([job, body]) => [job, body.parentId ?? null]), [['roadmap.breakdown', null], ['roadmap.repair', 'tr_1']]);
  assert.ok(box.state.roadmap.violations.some((v) => v.code === 'month_over_budget'));
  assert.equal(box.state.roadmap.source, 'repair_failed', 'not "fixed in 1 repair round" when it was not fixed');
  rm.edit('pursuits', 'p4', 'effortHours', '36');
  assert.deepEqual(box.state.roadmap.violations, []);
  assert.equal(box.state.roadmap.edited, true);
  rm.undo();
  assert.ok(box.state.roadmap.violations.length > 0);
});

test('accept writes roadmap, goals, milestones, pursuits and week targets, reports it, and hands over to arrange', async () => {
  const { box, rm } = harness([answer(GOOD, 'tr_1')]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  await rm.accept();
  const kinds = [...new Set(box.puts.map(([c]) => c))].sort();
  assert.deepEqual(kinds, ['goals', 'milestones', 'pursuits', 'roadmaps', 'weekTargets']);
  assert.equal(box.puts.filter(([c]) => c === 'goals').length, 2);
  assert.equal(box.outcomes.at(-1)[1].user.action, 'accepted');
  assert.deepEqual([box.state.roadmap, box.after], [null, 1]);
  await box.toasts.at(-1).undo();
  assert.equal(box.removes.length, box.puts.length);
});

test('a failed write removes what was written and keeps the tree (all or nothing)', async () => {
  const { box, rm } = harness([answer(GOOD, 'tr_1')], async (c) => c !== 'weekTargets');
  await rm.breakdown('my roadmap', 'deepseek-flash');
  await rm.accept();
  assert.equal(box.state.roadmap.status, 'ready');
  assert.equal(box.after, 0);
  assert.equal(box.removes.length, box.puts.length);
});

test('no text → a toast and no call; a failed call shows the error', async () => {
  const { box, rm } = harness([{ ok: false, status: 'timeout', id: 'tr_9' }]);
  await rm.breakdown('  ', 'm');
  assert.equal(box.calls.length, 0);
  await rm.breakdown('road', 'm');
  assert.deepEqual([box.state.roadmap.status, box.state.roadmap.error], ['error', 'timeout']);
});

test('a repair that fixes every check is labelled repaired', async () => {
  const { box, rm } = harness([answer(OVER_BUDGET_JAN_MS, 'tr_1'), answer(GOOD, 'tr_2')]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  assert.deepEqual([box.state.roadmap.source, box.state.roadmap.violations.length], ['repaired', 0]);
});
