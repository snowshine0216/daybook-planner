import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { asMinuteOfDay, asDurationMin } from '../../js/lib/time.js';
import { asDateKey } from '../../js/lib/dates-check.js';

const ROOT = new URL('../..', import.meta.url).pathname;
const TSC = join(ROOT, 'node_modules/.bin/tsc');

test('checked constructors validate minutes, durations and dates at runtime (C04)', () => {
  assert.equal(asMinuteOfDay(540), 540);
  assert.equal(asDurationMin(45), 45);
  assert.equal(asDateKey('2026-12-17'), '2026-12-17');
  assert.throws(() => asMinuteOfDay(-1), RangeError);
  assert.throws(() => asMinuteOfDay(1441), RangeError);
  assert.throws(() => asDurationMin(0), RangeError);
  assert.throws(() => asDateKey('2026-02-30'), RangeError);
});

test('project tsconfig passes no-emit checkJs without emitting files (C04/C05)', () => {
  execFileSync(TSC, ['--noEmit', '-p', join(ROOT, 'tsconfig.json')], { cwd: ROOT, stdio: 'pipe' });
});

test('a minute/date mismatch fails checkJs type checking (C04)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-ts-'));
  try {
    writeFileSync(join(dir, 'bad.js'), [
      `import { formatMin, asMinuteOfDay } from '${join(ROOT, 'js/lib/time.js')}';`,
      `import { addDays } from '${join(ROOT, 'js/lib/dates.js')}';`,
      `import { asDateKey } from '${join(ROOT, 'js/lib/dates-check.js')}';`,
      'export const a = formatMin(asDateKey("2026-12-17"));',
      'export const b = addDays(asMinuteOfDay(540), 1);',
    ].join('\n'));
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({
      compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', allowJs: true, checkJs: true, noEmit: true, strict: true },
      include: ['bad.js'],
    }));
    const res = spawnSync(TSC, ['--noEmit', '-p', join(dir, 'tsconfig.json')], { encoding: 'utf8' });
    assert.notEqual(res.status, 0);
    assert.match(`${res.stdout}${res.stderr}`, /TS2345/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
