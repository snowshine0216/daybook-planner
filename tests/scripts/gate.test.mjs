import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeDetails, pushTargets, criteriaForTask, checkCriteriaSteps, checkTaskTests, REQUIRED_TASK_TESTS } from '../../scripts/gate-policy.mjs';

const commit = 'a'.repeat(40);
const id = '20261217T120000Z';
const file = 'verification/verdicts/GATE.md';
const grade = ['Verdict: PASS', 'Task: GATE', 'Run: ' + id, 'Commit: ' + commit, 'Independent: yes',
  '', '| Criterion | Result | Evidence |', '|---|---|---|', '| Schedule | MET | J10b/checks.json |'].join('\n');

test('only an isolated grade for the exact implementation parent survives publication', () => {
  const inspect = changes => gradeDetails({ files: [file], parents: [commit], grade, ids: ['J10b'], ...changes });
  assert.deepEqual(inspect({}), { task: 'GATE', id, commit });
  for (const change of [{ files: [] }, { files: [file, 'js/app.js'] }, { parents: [commit, commit] },
    { parents: ['b'.repeat(40)] }, { files: ['verification/verdicts/T1.md'] }, { ids: ['J10'] },
    ...['PASS', 'yes', 'MET', 'J10b/checks.json'].map(s => ({ grade: grade.replace(s, 'FAIL') })),
    { grade: grade + '\n| other | NOT PROVEN | none |' }]) assert.throws(() => inspect(change));
});

test('missing or duplicate registered criteria fail even when all supplied rows say MET (C01)', () => {
  const base = ['Verdict: PASS', 'Task: GATE', 'Run: ' + id, 'Commit: ' + commit, 'Independent: yes',
    '', '| Criterion | Result | Evidence |', '|---|---|---|',
    '| display — renders coach reply | MET | J5/checks.json |',
    '| persistence — saved on disk | MET | J5/checks.json |', '| J5 | MET | J5/checks.json |'].join('\n');
  const inspect = (report, criteria) => gradeDetails({ files: [file], parents: [commit], grade: report, ids: ['J5'], criteria });
  assert.deepEqual(inspect(base, ['display', 'persistence']), { task: 'GATE', id, commit });
  const missingOne = base.replace('\n| persistence — saved on disk | MET | J5/checks.json |', '');
  assert.throws(() => inspect(missingOne, ['display', 'persistence']), /Missing required criterion: persistence/);
  const dup = base + '\n| display — repeated | MET | J5/checks.json |';
  assert.throws(() => inspect(dup, ['display', 'persistence']), /Duplicate criterion: display/);
});

test('criteriaForTask reads registered criterion IDs and evidence types from plan markdown (C01)', () => {
  const md = [
    '## Acceptance criteria registry',
    '| Task | Criterion ID | Evidence type | Observable outcome |',
    '|---|---|---|---|',
    '| TRUST | D1 | unit+gate | Bound criteria |',
    '| TRUST | D2 | rules+unit | AST boundaries |',
    '| OTHER | X1 | unit | Other task |',
  ].join('\n');
  assert.deepEqual(criteriaForTask(md, 'TRUST'), [
    { id: 'D1', evidenceType: 'unit+gate', outcome: 'Bound criteria' },
    { id: 'D2', evidenceType: 'rules+unit', outcome: 'AST boundaries' },
  ]);
  assert.deepEqual(criteriaForTask(md, 'GATE'), []);
});

test('criteriaForTask rejects malformed or truncated registry rows instead of silently dropping criteria', () => {
  const truncated = ['## Acceptance criteria registry', '| Task | Criterion ID | Evidence type | Observable outcome |', '|---|---|---|---|', '| TRUST | D1 | unit+gate | Bound criteria |', '| TRUST | D2 | rules+unit | Missing trailing pipe'].join('\n');
  assert.throws(() => criteriaForTask(truncated, 'TRUST'), /Malformed acceptance criteria row/);
  const duplicate = ['## Acceptance criteria registry', '| Task | Criterion ID | Evidence type | Observable outcome |', '|---|---|---|---|', '| TRUST | D1 | unit | First |', '| TRUST | D1 | unit | Second |'].join('\n');
  assert.throws(() => criteriaForTask(duplicate, 'TRUST'), /Duplicate acceptance criterion/);
});

test('registered evidence types must be cited in criterion rows and backed by passing steps (D1/D7)', () => {
  const criteria = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6'].map((cid) => ({ id: cid, evidenceType: 'unit' })).concat([{ id: 'D7', evidenceType: 'unit+mutate' }]);
  const baseRows = criteria.slice(0, 6).map((c) => `| ${c.id} | MET | unit.log |`);
  const make = (ev) => ['Verdict: PASS', 'Task: TRUST', 'Run: ' + id, 'Commit: ' + commit, 'Independent: yes',
    '', '| Criterion | Result | Evidence |', '|---|---|---|', ...baseRows,
    `| D7 | MET | ${ev} |`, '| J0 | MET | J0/checks.json |'].join('\n');
  const inspect = (ev) => gradeDetails({ files: ['verification/verdicts/TRUST.md'], parents: [commit], grade: make(ev), ids: ['J0'], criteria });
  assert.deepEqual(inspect('unit.log and mutate.log both pass'), { task: 'TRUST', id, commit });
  assert.throws(() => inspect('arbitrary prose without logs'), /Evidence for D7 must cite unit/);
  assert.throws(() => inspect('unit.log only'), /Evidence for D7 must cite mutate/);
  assert.doesNotThrow(() => checkCriteriaSteps(criteria, [{ name: 'unit', ok: true }, { name: 'mutate', ok: true }]));
  assert.throws(() => checkCriteriaSteps(criteria, [{ name: 'unit', ok: true }]), /Missing passing step mutate for D7/);
});

test('the hook inspects all published objects, excluding only deletion records', () => {
  const other = 'b'.repeat(40);
  const line = sha => 'refs/heads/work ' + sha + ' refs/heads/work ' + commit;
  assert.deepEqual(pushTargets([line(commit), line(other), line('0'.repeat(40)), ''].join('\n')), [commit, other]);
  assert.throws(() => pushTargets('invalid'));
});

test('empty or reduced REFLECT criterion registry blocks closure while legacy tasks remain intact (R0/V1)', () => {
  const reflectGrade = ['Verdict: PASS', 'Task: REFLECT', 'Run: ' + id, 'Commit: ' + commit, 'Independent: yes',
    '', '| Criterion | Result | Evidence |', '|---|---|---|', '| V1 | MET | unit.log |', '| J0 | MET | J0/checks.json |'].join('\n');
  assert.throws(
    () => gradeDetails({ files: ['verification/verdicts/REFLECT.md'], parents: [commit], grade: reflectGrade, ids: ['J0'], criteria: [] }),
    /Missing REFLECT criterion registry/,
  );
  const reduced = ['V1', 'V2', 'V3', 'V4', 'V5'].map((cid) => ({ id: cid, evidenceType: 'unit' }));
  assert.throws(
    () => gradeDetails({ files: ['verification/verdicts/REFLECT.md'], parents: [commit], grade: reflectGrade, ids: ['J0'], criteria: reduced }),
    /Incomplete REFLECT criterion registry: missing V6, V7, V8, V9, V10/,
  );
  assert.deepEqual(gradeDetails({ files: [file], parents: [commit], grade, ids: ['J10b'], criteria: [] }), { task: 'GATE', id, commit });
});

test('checkTaskTests rejects deleted, skipped, or duplicated Reflect deep checks (V1)', () => {
  const all = REQUIRED_TASK_TESTS.REFLECT.map((t) => ({ file: t.file, name: t.name, status: 'passed' }));
  assert.doesNotThrow(() => checkTaskTests('REFLECT', all));
  assert.throws(() => checkTaskTests('REFLECT', all.slice(1)), /Missing required REFLECT test/);
  assert.throws(() => checkTaskTests('REFLECT', [{ ...all[0], status: 'skipped' }, ...all.slice(1)]), /did not pass/);
  assert.throws(() => checkTaskTests('REFLECT', [all[0], ...all]), /Duplicate required REFLECT test/);
});

test('unsigned, edited and untrusted reports cannot pass signature verification', async () => {
  const { generateKeyPairSync, sign } = await import('node:crypto');
  const { signedBody } = await import('../../scripts/gate-policy.mjs');
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const signature = sign(null, Buffer.from(grade), privateKey).toString('base64');
  const signed = grade + '\n<!-- daybook-ed25519: ' + signature + ' -->\n';
  assert.equal(signedBody(signed, publicKey), grade);
  assert.throws(() => signedBody(grade, publicKey));
  assert.throws(() => signedBody(signed.replace('GATE', 'OTHER'), publicKey));
  assert.throws(() => signedBody(signed, generateKeyPairSync('ed25519').publicKey));
});

test('F7: checkRegisteredTaskTests and buildVerdict fail closed when a required REFLECT test is omitted without --task', async () => {
  const { checkRegisteredTaskTests, REQUIRED_TASK_TESTS } = await import('../../scripts/gate-policy.mjs');
  const { buildVerdict } = await import('../../scripts/verdict.mjs');
  const fullUnits = REQUIRED_TASK_TESTS.REFLECT.map((s) => ({ file: s.file, name: s.name, status: 'passed' }));
  assert.equal(checkRegisteredTaskTests(fullUnits).ok, true);
  const missingOne = checkRegisteredTaskTests(fullUnits.slice(1));
  assert.equal(missingOne.ok, false);
  assert.ok(missingOne.problems.some((p) => /Missing required REFLECT test/.test(p)));
  const steps = ['rules', 'typecheck', 'unit', 'mutate', 'e2e'].map((name) => ({ name, ok: true }));
  const v = buildVerdict(steps, { J0: [{ name: 'ok', ok: true }] }, { mode: 'full', taskTests: missingOne }, ['J0']);
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.failed.some((f) => f.startsWith('policy:')));
});
