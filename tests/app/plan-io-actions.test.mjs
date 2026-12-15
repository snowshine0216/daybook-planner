// Plan file actions (T8) with fake deps: downloads, preview, merge (snapshot first, all or nothing, undo), replace (typed REPLACE).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlanIoActions } from '../../js/app/plan-io-actions.js';
import { exportPlan } from '../../js/lib/plan-io.js';
import { STATE, EMPTY } from '../lib/plan-io.fixtures.mjs';

const FILE = JSON.stringify(exportPlan(STATE, '2026-12-16T02:00:00.000Z'));
const harness = (state = EMPTY, { putOk = true, snapOk = true, replaceOk = true, server = true } = {}) => {
  const box = { state: { ...state, planImport: null, store: { kind: server ? 'server' : 'local' } }, puts: [], removes: [], toasts: [], downloads: [], replaced: [], refreshed: [], snaps: 0 };
  let n = 0;
  const deps = {
    getState: () => box.state, setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (c, d) => { box.puts.push([c, d.id]); return putOk || box.puts.length < 3; }, remove: async (c, id) => { box.removes.push([c, id]); return true; },
    toast: (m, undo) => box.toasts.push({ m, undo }), now: () => '2026-12-16T03:00:00.000Z', makeId: (p) => `${p}-x${(n += 1)}`,
    download: (name, text, type) => box.downloads.push({ name, text, type }),
    planApi: { snapshot: async () => { box.snaps += 1; return snapOk ? 'merge-1' : null; }, replace: async (lists) => { box.replaced.push(lists); return replaceOk ? 'replace-1' : null; } },
    refresh: (names) => box.refreshed.push(...names),
  };
  return { box, io: createPlanIoActions(deps) };
};

test('export downloads the plan JSON and the progress report with dated names', () => {
  const { box, io } = harness(STATE);
  io.exportJson();
  io.exportReport();
  assert.deepEqual(box.downloads.map((d) => [d.name, d.type]), [['daybook-plan-2026-12-16.json', 'application/json'], ['daybook-progress-2026-12-16.md', 'text/markdown']]);
  assert.equal(JSON.parse(box.downloads[0].text).schema, 'daybook.plan/v1');
  assert.match(box.downloads[1].text, /^# Plan progress/);
});

test('opening a file shows the preview with counts; a bad file shows the reasons; a .md roadmap goes to the roadmap box', () => {
  const { box, io } = harness();
  io.openImport(FILE, 'plan.json');
  assert.deepEqual([box.state.planImport.status, box.state.planImport.diff.add.pursuits], ['preview', 3]);
  io.openImport('{nope', 'plan.json');
  assert.deepEqual([box.state.planImport.status, box.state.planImport.errors], ['error', ['The file is not JSON.']]);
  io.openImport('## Goal: run 10k by March', 'roadmap.md');
  assert.deepEqual([box.state.planImport, box.state.roadmap.status, box.state.roadmap.text, box.state.roadmapRound], [null, 'draft', '## Goal: run 10k by March', 1]);
});

test('merge takes a snapshot first, writes every new document, reports counts, and undo removes them', async () => {
  const { box, io } = harness();
  io.openImport(FILE, 'plan.json');
  await io.merge();
  assert.equal(box.snaps, 1);
  assert.equal(box.puts.length, 10);
  assert.equal(box.state.planImport, null);
  assert.match(box.toasts.at(-1).m, /Merged plan\.json: \+1 goal, \+2 milestones, \+3 pursuits, \+2 week targets, \+2 blocks/);
  await box.toasts.at(-1).undo();
  assert.equal(box.removes.length, 10);
});

test('merge stops if the snapshot fails, and is all or nothing if a write fails', async () => {
  const noSnap = harness(EMPTY, { snapOk: false });
  noSnap.io.openImport(FILE, 'plan.json');
  await noSnap.io.merge();
  assert.deepEqual([noSnap.box.puts.length, noSnap.box.state.planImport.status], [0, 'preview']);
  const failing = harness(EMPTY, { putOk: false });
  failing.io.openImport(FILE, 'plan.json');
  await failing.io.merge();
  assert.equal(failing.box.removes.length, 10);
  assert.equal(failing.box.state.planImport.status, 'preview');
});

test('replace needs the typed word REPLACE and the local server; then sends the lists and reloads them', async () => {
  const { box, io } = harness(STATE);
  io.openImport(FILE, 'plan.json');
  await io.replace('replace');
  assert.deepEqual(box.replaced, []);
  assert.match(box.toasts.at(-1).m, /Type REPLACE/);
  await io.replace('REPLACE');
  assert.deepEqual(Object.keys(box.replaced[0]).sort(), ['goals', 'items', 'milestones', 'pursuits', 'weekTargets']);
  assert.deepEqual(box.refreshed.sort(), ['goals', 'items', 'milestones', 'pursuits', 'weekTargets']);
  assert.match(box.toasts.at(-1).m, /snapshot replace-1/);
  const local = harness(STATE, { server: false });
  local.io.openImport(FILE, 'plan.json');
  await local.io.replace('REPLACE');
  assert.deepEqual(local.box.replaced, []);
  assert.match(local.box.toasts.at(-1).m, /local server/);
});
