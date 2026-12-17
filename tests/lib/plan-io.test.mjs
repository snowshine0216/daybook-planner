// plan-io (T8, D9): daybook.plan/v1 export, file checks, diff preview, merge with id remap, replace lists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportPlan, parsePlanFile, diffImport, mergePlan, replaceLists, PLAN_SCHEMA } from '../../js/lib/plan-io.js';
import { STATE, EMPTY } from './plan-io.fixtures.mjs';

const NOW = '2026-12-16T02:00:00.000Z';
let n = 0;
const makeId = (p) => `${p}-new${(n += 1)}`;
// Apply merge writes to a state the way the store would (put = upsert by id).
const applyWrites = (state, writes) => writes.reduce((s, [c, d]) => ({ ...s, [c]: [...s[c].filter((x) => x.id !== d.id), d] }), state);

test('export holds outcome goals, milestones, pursuits, week targets, linked blocks and progress; not period goals or plain tasks', () => {
  const f = exportPlan(STATE, NOW);
  assert.equal(f.schema, PLAN_SCHEMA);
  assert.equal(f.exportedAt, NOW);
  assert.deepEqual(f.goals.map((g) => g.id), ['goal-1']);
  assert.deepEqual([f.milestones.length, f.pursuits.length, f.weekTargets.length], [2, 3, 2]);
  assert.deepEqual(f.blocks.map((b) => b.id), ['it-1', 'it-2']);
  assert.deepEqual(Object.keys(f.progress), ['goal-1']);
  assert.deepEqual(Object.keys(f.progress['goal-1']).sort(), ['done', 'expected', 'planned', 'status']);
  assert.equal(f.progress['goal-1'].done, 2);
});

test('round trip: export → import into empty → export again is equal except exportedAt (D9)', () => {
  const file = JSON.stringify(exportPlan(STATE, NOW));
  const parsed = parsePlanFile(file);
  assert.equal(parsed.ok, true, parsed.errors?.join());
  const { writes } = mergePlan(parsed.plan, EMPTY, makeId);
  const again = exportPlan(applyWrites(EMPTY, writes), '2026-12-20T00:00:00.000Z');
  assert.deepEqual({ ...again, exportedAt: null }, { ...JSON.parse(file), exportedAt: null });
});

test('round trip holds for random plans too (property)', () => {
  const pick = (list, seed) => list.filter((_, i) => (seed >> i) & 1);
  for (let seed = 0; seed < 32; seed += 1) {
    const state = { ...STATE, weekTargets: pick(STATE.weekTargets, seed), items: pick(STATE.items, seed >> 2) };
    const { writes } = mergePlan(parsePlanFile(JSON.stringify(exportPlan(state, NOW))).plan, EMPTY, makeId);
    const back = exportPlan(applyWrites(EMPTY, writes), NOW);
    assert.deepEqual(back, exportPlan(state, NOW), `seed ${seed}`);
  }
});

test('the file check names what is wrong: not JSON, wrong schema, missing lists, broken links', () => {
  assert.match(parsePlanFile('{nope').errors[0], /not JSON/);
  assert.match(parsePlanFile(JSON.stringify({ schema: 'other/v9' })).errors[0], /daybook\.plan\/v1/);
  const f = exportPlan(STATE, NOW);
  assert.match(parsePlanFile(JSON.stringify({ ...f, pursuits: 'x' })).errors.join(), /pursuits must be a list/);
  const broken = { ...f, milestones: [{ ...f.milestones[0], goalId: 'goal-404' }, f.milestones[1]] };
  assert.match(parsePlanFile(JSON.stringify(broken)).errors.join(), /Read DDIA 1-3.*goal-404/);
  assert.match(parsePlanFile(JSON.stringify({ ...f, blocks: [{ ...f.blocks[0], pursuitId: 'nope' }] })).errors.join(), /block .*nope/);
});

test('diff preview: into empty everything is new; into the same plan nothing is; a same-title, other-id goal is a conflict', () => {
  const plan = exportPlan(STATE, NOW);
  assert.deepEqual(diffImport(plan, EMPTY).add, { goals: 1, milestones: 2, pursuits: 3, weekTargets: 2, blocks: 2 });
  const same = diffImport(plan, STATE);
  assert.deepEqual([same.add, same.unchanged], [{ goals: 0, milestones: 0, pursuits: 0, weekTargets: 0, blocks: 0 }, 10]);
  const other = { ...EMPTY, goals: [{ ...STATE.goals[0], id: 'goal-9' }] };
  assert.deepEqual(diffImport(plan, other).conflicts, [{ kind: 'goal', title: 'Ship a RAG demo' }]);
});

test('merge into a state where an id is taken by a different doc remaps that id and every link to it', () => {
  const plan = exportPlan(STATE, NOW);
  const taken = { ...EMPTY, pursuits: [{ id: 'pur-1', title: 'Something else', status: 'active' }] };
  const { writes, remapped } = mergePlan(plan, taken, makeId);
  const pur = writes.filter(([c]) => c === 'pursuits').map(([, d]) => d);
  const ddia = pur.find((p) => p.title === 'DDIA ch.1-3');
  assert.notEqual(ddia.id, 'pur-1');
  assert.equal(remapped, 1);
  assert.deepEqual(pur.find((p) => p.id === 'pur-2').prerequisites, [ddia.id]);
  assert.ok(writes.filter(([c, d]) => c === 'weekTargets').every(([, d]) => d.pursuitId === ddia.id));
  assert.ok(writes.filter(([c, d]) => c === 'items').every(([, d]) => d.pursuitId === ddia.id));
  assert.ok(!writes.some(([c, d]) => c === 'pursuits' && d.title === 'Something else'));
});

test('merging the same file twice writes nothing the second time', () => {
  const plan = exportPlan(STATE, NOW);
  assert.deepEqual(mergePlan(plan, STATE, makeId).writes, []);
});

test('replace lists: the plan replaces plan data; period goals and plain tasks stay', () => {
  const plan = exportPlan({ ...STATE, goals: [STATE.goals[0]], items: [STATE.items[0]] }, NOW);
  const lists = replaceLists(plan, STATE);
  assert.deepEqual(lists.goals.map((g) => g.id), ['wk-1', 'goal-1']);
  assert.deepEqual(lists.items.map((i) => i.id), ['it-3', 'it-1']);
  assert.deepEqual(Object.keys(lists).sort(), ['goals', 'items', 'milestones', 'pursuits', 'weekTargets']);
});

test('T8 grade S4: a goal whose title was edited by hand, with nothing new under it, is kept as yours, not added as an empty copy', () => {
  const file = exportPlan(STATE, NOW);
  const edited = { ...file, goals: file.goals.map((g) => (g.id === 'goal-1' ? { ...g, title: 'Ship a RAG demo — EDITED BY HAND' } : g)) };
  const m = mergePlan(edited, STATE, (p) => `${p}-new`);
  assert.deepEqual(m.writes, []);
  const d = diffImport(edited, STATE);
  assert.equal(d.add.goals, 0);
  assert.deepEqual(d.kept, [{ kind: 'goal', title: 'Ship a RAG demo', as: 'Ship a RAG demo — EDITED BY HAND' }]);
});

test('T8 grade S4: an edited goal that brings a new milestone is added as its own goal, with that milestone', () => {
  const file = exportPlan(STATE, NOW);
  const edited = { ...file, goals: file.goals.map((g) => ({ ...g, title: 'Other goal' })),
    milestones: [...file.milestones, { ...file.milestones[0], id: 'ms-9', title: 'New month' }] };
  const m = mergePlan(edited, STATE, (p) => `${p}-new`);
  assert.deepEqual(m.writes.map(([c, x]) => [c, x.id, x.goalId ?? null]), [['goals', 'goal-new', null], ['milestones', 'ms-9', 'goal-new']]);
});

test('T17: prerequisite-only remaps survive pruning, including chains and preview counts', () => {
  const pursuit = (id, title, prerequisites = []) => ({ id, title, prerequisites, effortHours: 1 });
  const plan = { schema: PLAN_SCHEMA, goals: [], milestones: [], weekTargets: [], blocks: [],
    pursuits: [pursuit('a', 'Foundation'), pursuit('b', 'Intermediate', ['a']), pursuit('c', 'Advanced', ['b'])] };
  const state = { ...EMPTY, pursuits: [pursuit('a', 'Foundation renamed'), pursuit('b', 'Intermediate renamed')] };
  assert.equal(parsePlanFile(JSON.stringify(plan)).ok, true);
  const result = mergePlan(plan, state, (p) => `${p}-${++n}`);
  assert.equal(result.writes.length, 3);
  const merged = applyWrites(state, result.writes);
  const foundation = merged.pursuits.find((p) => p.title === 'Foundation');
  const intermediate = merged.pursuits.find((p) => p.title === 'Intermediate');
  assert.deepEqual(intermediate.prerequisites, [foundation.id]);
  assert.deepEqual(merged.pursuits.find((p) => p.title === 'Advanced').prerequisites, [intermediate.id]);
  assert.equal(merged.pursuits.find((p) => p.id === 'a').title, 'Foundation renamed');
  assert.deepEqual(diffImport(plan, state).add, { goals: 0, milestones: 0, pursuits: 3, weekTargets: 0, blocks: 0 });
  assert.deepEqual(diffImport(plan, state).kept, []);
  assert.equal(parsePlanFile(JSON.stringify({ ...plan, pursuits: merged.pursuits })).ok, true);
});

test('T17: preview uses distinct remapped ids and prunes unreferenced copies beside prerequisite chains', () => {
  const pursuit = (id, title, prerequisites = []) => ({ id, title, prerequisites, effortHours: 1 });
  const plan = { schema: PLAN_SCHEMA, goals: [], milestones: [], weekTargets: [], blocks: [],
    pursuits: [pursuit('unused', 'Unused'), pursuit('a', 'Foundation'), pursuit('b', 'Advanced', ['a'])] };
  const state = { ...EMPTY, pursuits: [pursuit('unused', 'Unused renamed'), pursuit('a', 'Foundation renamed')] };
  assert.equal(diffImport(plan, state).add.pursuits, 2);
  assert.deepEqual(diffImport(plan, state).kept, [{ kind: 'pursuit', title: 'Unused renamed', as: 'Unused' }]);
  assert.equal(mergePlan(plan, state, (p) => `${p}-${++n}`).writes.length, 2);
});

test('T17: prototype property names stay literal ids unless explicitly remapped', () => {
  for (const id of ['constructor', 'toString', '__proto__']) {
    const plan = { schema: PLAN_SCHEMA, goals: [], milestones: [], weekTargets: [], blocks: [],
      pursuits: [{ id, title: 'Foundation', effortHours: 1 }, { id: 'dependent', title: 'Advanced', effortHours: 1, prerequisites: [id] }] };
    assert.equal(parsePlanFile(JSON.stringify(plan)).ok, true);
    const { writes } = mergePlan(plan, EMPTY, makeId);
    assert.deepEqual(writes.find(([, d]) => d.id === 'dependent')[1].prerequisites, [id]);
    const state = { ...EMPTY, pursuits: [{ id, title: 'Renamed' }] };
    const renamed = mergePlan(plan, state, (p) => `${p}-new`).writes;
    assert.deepEqual(renamed.find(([, d]) => d.id === 'dependent')[1].prerequisites, ['pur-new']);
  }
});

test('T17: a long dependency chain is preserved, independent renamed copies are pruned', () => {
  const pursuits = Array.from({ length: 2000 }, (_, i) => ({ id: `p${i}`, title: `Part ${i}`, effortHours: 1, prerequisites: i ? [`p${i - 1}`] : [] }));
  const plan = { schema: PLAN_SCHEMA, goals: [], milestones: [], weekTargets: [], blocks: [], pursuits };
  const state = { ...EMPTY, pursuits: pursuits.slice(0, -1).map((p) => ({ ...p, title: `${p.title} renamed` })) };
  const merged = mergePlan(plan, state, (prefix, id) => `${prefix}-${id}-new`);
  assert.equal(merged.writes.length, 2000);
  assert.deepEqual(merged.writes.at(-1)[1].prerequisites, ['pur-p1998-new']);
  const isolated = { ...plan, pursuits: pursuits.map((p) => ({ ...p, prerequisites: [] })) };
  assert.equal(mergePlan(isolated, state, (prefix, id) => `${prefix}-${id}-new`).writes.length, 1);
});
