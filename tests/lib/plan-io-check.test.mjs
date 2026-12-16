// Plan file checks (T8 grade S2/S3): duplicate ids and bad field values are named, row by row, before anything is merged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlanFile } from '../../js/lib/plan-io-check.js';
import { exportPlan } from '../../js/lib/plan-io.js';
import { STATE } from './plan-io.fixtures.mjs';

const FILE = exportPlan(STATE, '2026-12-16T02:00:00.000Z');
const check = (patch) => parsePlanFile(JSON.stringify({ ...FILE, ...patch }));
const at = (list, i, patch) => list.map((d, j) => (j === i ? { ...d, ...patch } : d));

test('an exported plan passes', () => assert.equal(check({}).ok, true));

test('S2: an id used twice in one list is named', () => {
  const r = check({ blocks: at(FILE.blocks, 1, { id: FILE.blocks[0].id }) });
  assert.deepEqual(r.errors, [`blocks: the id ${FILE.blocks[0].id} is used twice.`]);
  assert.match(check({ goals: [FILE.goals[0], FILE.goals[0]] }).errors[0], /goals: the id goal-1 is used twice/);
});

test('S3: a block past midnight, a bad date or a number as a title is refused with the row named', () => {
  assert.deepEqual(check({ blocks: at(FILE.blocks, 0, { slot: 30, hours: 50 }) }).errors, ['Block “DDIA ch.1-3 2026-12-15”: slot must be a whole hour 0-23; hours must be 1-12 and end by midnight.']);
  assert.deepEqual(check({ blocks: at(FILE.blocks, 0, { date: 'not-a-date' }) }).errors, ['Block “DDIA ch.1-3 not-a-date”: date must be YYYY-MM-DD.']);
  assert.deepEqual(check({ goals: at(FILE.goals, 0, { title: 42 }) }).errors, ['Goal “42”: title must be text.']);
});

test('S3: goal dates of the wrong type and odd numbers in other lists are refused, not thrown', () => {
  assert.deepEqual(check({ goals: at(FILE.goals, 0, { startDate: 'x', targetDate: 7 }) }).errors, ['Goal “Ship a RAG demo”: startDate and targetDate must be YYYY-MM-DD.']);
  assert.deepEqual(check({ milestones: at(FILE.milestones, 0, { month: '12/2026', effortHours: -1 }) }).errors,
    ['Milestone “Read DDIA 1-3”: month must be YYYY-MM; effortHours must be 0-2000.']);
  assert.deepEqual(check({ weekTargets: at(FILE.weekTargets, 0, { hours: 'lots' }) }).errors, ['Week target “2026-W51”: hours must be 0-84.']);
  assert.deepEqual(check({ pursuits: at(FILE.pursuits, 0, { effortHours: null }) }).errors, ['Pursuit “DDIA ch.1-3”: effortHours must be 0-1000.']);
});

test('T8 grade N1/N2: ids the server would refuse, a weekly goal and an unlinked task are named, not merged', () => {
  assert.deepEqual(check({ pursuits: at(FILE.pursuits, 2, { id: '../../evil' }) }).errors, ['pursuits: the id ../../evil has characters a plan id cannot have.']);
  assert.deepEqual(check({ goals: [...FILE.goals, { id: 'wk-9', period: 'week', title: 'Focus', startDate: '2026-12-14', targetDate: '2026-12-20', weeklyBudgetHours: 0 }] }).errors,
    ['Goal “Focus”: only outcome goals (kind "outcome") belong in a plan file.']);
  assert.deepEqual(check({ blocks: [...FILE.blocks, { id: 'it-9', title: 'Dentist', date: '2026-12-18', slot: 9, hours: 1 }] }).errors,
    ['Block “Dentist 2026-12-18”: a block must belong to a pursuit (pursuitId).']);
});

test('T17: malformed prerequisite containers and entries become named errors before link traversal', () => {
  for (const prerequisites of ['pur-1', {}, 2, false, [null], [7], [{}], ['']]) {
    const result = check({ pursuits: at(FILE.pursuits, 1, { prerequisites }) });
    assert.equal(result.ok, false, JSON.stringify(prerequisites));
    assert.match(result.errors.join(), /Pursuit “Retrieval pipeline”.*prerequisites must be a list of ids/);
  }
  for (const prerequisites of [undefined, null, [], ['pur-1']]) {
    assert.equal(check({ pursuits: at(FILE.pursuits, 1, { prerequisites }) }).ok, true);
  }
});

test('reject malformed resources before an import can break the Plan tab', () => {
  for (const resources of ['bad', [42]]) {
    assert.match(check({ pursuits: at(FILE.pursuits, 0, { resources }) }).errors[0], /resources/);
  }
});
