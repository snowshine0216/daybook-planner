import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { journeysForTask } from '../../scripts/verdict.mjs';
import { criteriaForTask } from '../../scripts/gate-policy.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const RUN = '20261217T120000Z';
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const makeRepo = () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-3a-'));
  for (const d of ['scripts', 'tasks', 'verification']) cpSync(join(ROOT, d), join(dir, d), {
    recursive: true, filter: (s) => !s.includes('verification/runs'),
  });
  git(dir, 'init');
  git(dir, 'config', 'user.email', 'test@local');
  git(dir, 'config', 'user.name', 'Test');
  git(dir, 'add', '.');
  git(dir, 'commit', '-m', 'impl');
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  writeFileSync(join(dir, '.git/daybook-grade.pem'), privateKey.export({ type: 'pkcs8', format: 'pem' }));
  writeFileSync(join(dir, '.git/daybook-grade.pem.pub'), publicKey.export({ type: 'spki', format: 'pem' }));
  return { dir, commit: git(dir, 'rev-parse', 'HEAD'), privateKey };
};

const writeJourneys = (runDir, ids, steps) => {
  for (const j of ids) {
    mkdirSync(join(runDir, j), { recursive: true });
    writeFileSync(join(runDir, j, 'checks.json'), JSON.stringify([{ name: 'ok', ok: true }]));
    writeFileSync(join(runDir, j, '01.png'), 'png');
  }
  for (const s of steps) writeFileSync(join(runDir, `${s}.log`), 'ok\n');
  writeFileSync(join(runDir, 'playwright.json'), JSON.stringify({ stats: { expected: ids.length, skipped: 0, flaky: 0, unexpected: 0 } }));
};

const writeRun = (dir, commit, { mode = 'full', skipC1 = false, runCommit = commit, omitMutate = false } = {}) => {
  const runDir = join(dir, 'verification/runs', RUN);
  const ids = journeysForTask(readFileSync(join(dir, 'verification/feature-map.md'), 'utf8'));
  const reg = JSON.parse(readFileSync(join(dir, 'verification/correction-checks.json'), 'utf8'));
  const units = Object.entries(reg).flatMap(([cid, e]) => (e.unit ?? []).map((u) => ({
    ...u, status: skipC1 && cid === 'C1' ? 'skipped' : 'passed',
  })));
  const stepNames = omitMutate ? ['rules', 'typecheck', 'unit', 'e2e'] : ['rules', 'typecheck', 'unit', 'mutate', 'e2e'];
  mkdirSync(runDir, { recursive: true });
  writeJourneys(runDir, ids, stepNames);
  const rules = [...new Set(Object.values(reg).flatMap((e) => e.rules ?? []))];
  writeFileSync(join(runDir, 'rule-results.json'), JSON.stringify(rules));
  writeFileSync(join(runDir, 'unit-results.json'), JSON.stringify(units));
  const journeys = Object.fromEntries(ids.map((j) => [j, { ok: true, checks: 1, failed: [] }]));
  writeFileSync(join(runDir, 'verdict.json'), JSON.stringify({
    runId: RUN, task: 'TRUST', grep: null, mode, commit: runCommit, dirty: false, verdict: 'PASS',
    steps: stepNames.map((name) => ({ name, ok: true, ms: 1 })), journeys, failed: [],
  }));
  return ids;
};

const sampleEvidence = 'rules.log typecheck.log unit.log mutate.log verdict.json J0/checks.json';

const signGrade = (dir, commit, ids, privateKey, { omitCriterion = null, tamper = false } = {}) => {
  const criteria = criteriaForTask(readFileSync(join(dir, 'tasks/plan.md'), 'utf8'), 'TRUST')
    .filter((c) => c.id !== omitCriterion);
  const rows = [
    ...criteria.map((c) => `| ${c.id} — ${c.outcome} | MET | ${sampleEvidence} |`),
    ...ids.map((j) => `| ${j} | MET | ${j}/checks.json |`),
  ];
  const body = `Verdict: PASS\nTask: TRUST\nRun: ${RUN}\nCommit: ${commit}\nIndependent: yes\n\n| Criterion | Result | Evidence |\n|---|---|---|\n${rows.join('\n')}\n`;
  const sig = sign(null, Buffer.from(body), privateKey).toString('base64');
  const out = `${tamper ? body.replace('verdict.json', 'edited.json') : body}\n<!-- daybook-ed25519: ${sig} -->\n`;
  writeFileSync(join(dir, 'verification/verdicts/TRUST.md'), out);
};

const runComplete = (cwd) => execFileSync(process.execPath, ['scripts/complete.mjs', 'TRUST', RUN], { cwd, encoding: 'utf8' });

test('Checkpoint 3a: signed happy path closes and rejects missing criterion, missing mutate, skipped check, fast mode, stale run or tamper', () => {
  const { dir, commit, privateKey } = makeRepo();
  try {
    const ids = writeRun(dir, commit);
    signGrade(dir, commit, ids, privateKey);
    assert.match(runComplete(dir), /^PASS TRUST/);
    for (const bad of [{ omitCriterion: 'D4' }, { tamper: true }]) {
      signGrade(dir, commit, ids, privateKey, bad);
      assert.throws(() => runComplete(dir));
    }
    signGrade(dir, commit, ids, privateKey);
    for (const bad of [{ omitMutate: true }, { skipC1: true }, { mode: 'fast' }, { runCommit: 'b'.repeat(40) }]) {
      writeRun(dir, commit, bad);
      assert.throws(() => runComplete(dir));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
