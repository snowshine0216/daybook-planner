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
  assert.deepEqual([r.status, r.violations.length, box.calls.length, box.calls[0][0], box.calls[0][1].promptVersion], ['ready', 0, 1, 'roadmap.breakdown', 'breakdown@2']);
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
  assert.equal(box.state.roadmap.edits, 1);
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

// January's 52h, with 8h moved to March: same goals, dates, budgets and total effort (the repair may move work).
const MOVED = { ...OVER_BUDGET_JAN_MS, milestones: OVER_BUDGET_JAN_MS.milestones.map((m) => (m.key === 'g1m2' ? { ...m, effortHours: 44 } : m.key === 'g1m4' ? { ...m, effortHours: 38 } : m)),
  pursuits: OVER_BUDGET_JAN_MS.pursuits.map((p) => (p.key === 'p4' ? { ...p, effortHours: 44 } : p)) };

test('a repair that fixes every check by moving work is labelled repaired; the breakdown record points at it', async () => {
  const { box, rm } = harness([answer(OVER_BUDGET_JAN_MS, 'tr_1'), answer(MOVED, 'tr_2')]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  assert.deepEqual([box.state.roadmap.source, box.state.roadmap.violations.length], ['repaired', 0]);
  assert.equal(box.calls[1][1].promptVersion, 'breakdown-repair@2');
  assert.ok(box.outcomes.some(([id, o]) => id === 'tr_1' && o.repairedBy === 'tr_2'));
  assert.ok(box.spans.some((s) => s.name === 'roadmap.repair' && s.kind === 'det'));
});

test('T7 grade B1: a repair that passes by cutting your effort is not used; the first answer stays, the change is named', async () => {
  const { box, rm } = harness([answer(OVER_BUDGET_JAN_MS, 'tr_1'), answer(GOOD, 'tr_2')]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  const r = box.state.roadmap;
  assert.equal(r.source, 'repair_rejected');
  assert.deepEqual(r.changes, ['LLM evaluation engineer: effort 188h → 172h']);
  assert.ok(r.violations.some((v) => v.code === 'month_over_budget'), 'the over-budget month is still shown');
  assert.ok(box.spans.some((s) => s.name === 'roadmap.guard' && s.result.rejected));
});

test('T7 grade B1: a goal over its own budget is a shortfall for you: no repair call, the note is shown', async () => {
  const short = { ...GOOD, goals: GOOD.goals.map((g) => (g.key === 'g2' ? { ...g, weeklyBudgetHours: 1 } : g)) };
  const { box, rm } = harness([{ ...answer(short, 'tr_1'), json: { ...answer(short).json, notes: 'does not fit' } }]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  assert.equal(box.calls.length, 1);
  assert.deepEqual([box.state.roadmap.source, box.state.roadmap.notes], ['llm', 'does not fit']);
  assert.ok(box.state.roadmap.violations.some((v) => v.code === 'goal_over_budget'));
});

test('T7 grade S1: regenerate sends the pinned rows to the model and keeps them when its keys change', async () => {
  const rekeyed = { ...GOOD, goals: GOOD.goals.map((g) => ({ ...g, key: `${g.key}x` })), milestones: GOOD.milestones.map((m) => ({ ...m, key: `${m.key}x`, goalKey: `${m.goalKey}x` })),
    pursuits: GOOD.pursuits.map((p) => ({ ...p, key: `${p.key}x`, milestoneKey: `${p.milestoneKey}x`, ...(p.after ? { after: `${p.after}x` } : {}) })) };
  const { box, rm } = harness([answer(GOOD, 'tr_1'), answer(rekeyed, 'tr_2')]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  rm.edit('pursuits', 'p2', 'effortHours', '5');
  await rm.breakdown('my roadmap', 'deepseek-flash');
  const sent = JSON.parse(box.calls[1][1].messages[1].content).keep;
  assert.deepEqual(sent.pursuits.map((p) => [p.key, p.effortHours]), [['p2', 5]]);
  const t = box.state.roadmap.tree;
  assert.deepEqual([t.goals.length, t.pursuits.filter((p) => p.title === 'makemore 1-2').map((p) => [p.milestoneKey, p.effortHours])], [2, [['g1m1', 5]]]);
  assert.equal(box.state.roadmap.kept, true);
});

test('T7 grade S3/S5/S7: add goal, month and pursuit rows; an incomplete row blocks accept; a milestone can be ticked', async () => {
  const { box, rm } = harness([answer(GOOD, 'tr_1')]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  rm.addGoal();
  rm.addPursuit('g1m2');
  rm.addMilestone('g2');
  const t = box.state.roadmap.tree;
  assert.deepEqual([t.goals.length, t.pursuits.at(-1).milestoneKey, t.milestones.filter((m) => m.goalKey === 'g2').length], [3, 'g1m2', 6]);
  rm.edit('goals', 'g1', 'weeklyBudgetHours', '0');
  await rm.accept();
  assert.equal(box.puts.length, 0);
  assert.match(box.toasts.at(-1).m, /Complete the red rows/);
  box.state = { ...box.state, milestones: [{ id: 'ms-1', status: 'open', title: 'M' }] };
  await rm.tickMilestone('ms-1', true);
  assert.deepEqual(box.puts.at(-1).slice(0, 1).concat(box.puts.at(-1)[1].status), ['milestones', 'done']);
});

test('T7 grade N9: accept reports the number of edits; undo of the accept is reported as undone', async () => {
  const { box, rm } = harness([answer(GOOD, 'tr_1')]);
  await rm.breakdown('my roadmap', 'deepseek-flash');
  rm.edit('pursuits', 'p2', 'title', 'makemore 1-3');
  rm.edit('pursuits', 'p3', 'title', 'SQL');
  await rm.accept();
  assert.deepEqual(box.outcomes.at(-1), ['tr_1', { user: { action: 'accepted', goals: 2, edits: 2, problems: 0 } }]);
  await box.toasts.at(-1).undo();
  assert.equal(box.outcomes.at(-1)[1].user.action, 'undone');
});
