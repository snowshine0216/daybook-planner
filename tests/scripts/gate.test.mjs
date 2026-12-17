import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeDetails, pushTargets } from '../../scripts/gate-policy.mjs';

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

test('the hook inspects all published objects, excluding only deletion records', () => {
  const other = 'b'.repeat(40);
  const line = sha => 'refs/heads/work ' + sha + ' refs/heads/work ' + commit;
  assert.deepEqual(pushTargets([line(commit), line(other), line('0'.repeat(40)), ''].join('\n')), [commit, other]);
  assert.throws(() => pushTargets('invalid'));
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
