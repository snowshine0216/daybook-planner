import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = 'scripts/daybook-backup.py';
const call = (...args) => execFileSync('python3', [script, ...args], { encoding: 'utf8' });
const fail = (...args) => spawnSync('python3', [script, ...args], { encoding: 'utf8' });
const files = new Map([
  ['items.json', '[{"id":"synthetic"}]\n'],
  ['notes.json', '[{"title":"恢复 Ω"}]\n'],
  ['snapshots/2026-12-23/notes.json', '[]\n'],
  ['traces/2026-12-23.jsonl', '{"status":"ok"}\n'],
  ['trash/previous/reviews.json', '[]\n'],
]);

const fixture = (t) => {
  const root = mkdtempSync(join(tmpdir(), 'daybook-backup-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'data'), dest = join(root, 'backups');
  for (const dir of ['snapshots/2026-12-23', 'traces', 'trash/previous']) mkdirSync(join(source, dir), { recursive: true });
  for (const [name, value] of files) writeFileSync(join(source, name), value);
  writeFileSync(join(source, '.data-lock.sqlite'), 'runtime');
  writeFileSync(join(source, 'items.json.incomplete.tmp'), 'runtime');
  return { root, source, dest, backup: (...args) => call('create', source, dest, ...args).trim().split('\n').at(-1) };
};

test('VPS-BACKUP B1: a private archive restores the exact persistent Daybook bytes', (t) => {
  const { root, dest, backup } = fixture(t);
  const archive = backup();
  assert.equal(statSync(dest).mode & 0o777, 0o700);
  assert.equal(statSync(archive).mode & 0o777, 0o600);
  assert.match(call('verify', archive), /Verified 5 files/);
  const restored = join(root, 'restored');
  mkdirSync(restored);
  execFileSync('tar', ['-xzf', archive, '-C', restored]);
  for (const [name, value] of files) assert.equal(readFileSync(join(restored, 'data', name), 'utf8'), value);
  assert.deepEqual(readdirSync(join(restored, 'data')).sort(), ['items.json', 'notes.json', 'snapshots', 'traces', 'trash']);
});

test('VPS-BACKUP B1: verify rejects truncation and unexpected archive members', (t) => {
  const { root, backup } = fixture(t);
  const archive = backup();
  const broken = join(root, 'broken.tar.gz');
  writeFileSync(broken, readFileSync(archive).subarray(0, 80));
  assert.equal(fail('verify', broken).status, 1);
  execFileSync('python3', ['-c', 'import io,sys,tarfile; t=tarfile.open(sys.argv[1],"w:gz"); i=tarfile.TarInfo("../unexpected"); i.size=1; t.addfile(i,io.BytesIO(b"x")); t.close()', broken]);
  assert.equal(fail('verify', broken).status, 1);
});

test('VPS-BACKUP B2: retain two verified generations and keep earlier backups on source failure', (t) => {
  const { source, dest, backup } = fixture(t);
  const first = backup('--keep', '2');
  const second = backup('--keep', '2');
  const third = backup('--keep', '2');
  assert.equal(readdirSync(dest).filter((name) => name.endsWith('.tar.gz')).length, 2);
  assert.throws(() => statSync(first), { code: 'ENOENT' });
  writeFileSync(join(dest, 'operator.tar.gz'), 'unrelated');
  symlinkSync(join(source, 'notes.json'), join(source, 'unexpected-link'));
  assert.equal(fail('create', source, dest, '--keep', '1').status, 1);
  assert.match(call('verify', second), /Verified 5 files/);
  assert.match(call('verify', third), /Verified 5 files/);
  assert.equal(readFileSync(join(dest, 'operator.tar.gz'), 'utf8'), 'unrelated');
});

test('VPS-BACKUP B3: timer and SOP agree on the verifiable restore workflow', () => {
  const timer = readFileSync('config/daybook-vps/daybook-backup.timer', 'utf8');
  const service = readFileSync('config/daybook-vps/daybook-backup.service', 'utf8');
  const sop = readFileSync('docs/daybook-vps-sop.md', 'utf8');
  assert.match(timer, /OnCalendar=\*-\*-\* 03:30:00 Asia\/Singapore\nPersistent=true/);
  assert.match(service, /daybook-backup\.py create \/var\/lib\/daybook\/data \/var\/backups\/daybook --keep 30/);
  for (const term of ['Git', 'Cloudflare Access', '/etc/daybook/daybook.env', '/api/llm/status', 'daybook-backup.py verify', '/var/backups/daybook']) {
    assert.ok(sop.includes(term), term);
  }
});
