import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journeysForTask } from '../../scripts/verdict.mjs';

const map = readFileSync('verification/feature-map.md', 'utf8');
test('shared, suffixed, correction and re-grade journeys belong to each task', () => {
  for (const [task, ids] of Object.entries({
    T6: ['J10', 'J10b', 'J11'], T7: ['J12', 'J12b'], T11: ['J4'], T13: ['J4', 'J6'],
    'V2-1': ['J15'], 'V2-4': ['J15'], 'V2-2': ['J16'], 'V2-3': ['J16'], C7: ['J16'],
  })) assert.deepEqual(journeysForTask(map, task), ids);
});

test('only a matching independent grade can close a verified clean revision', async () => {
  const { canClose } = await import('../../scripts/completion.mjs');
  const run = { task: 'T6', commit: 'abc', runId: 'r1', dirty: false, verdict: 'PASS', grep: null };
  const grade = 'Verdict: PASS\nTask: T6\nRun: r1\nCommit: abc\nIndependent: yes\n\n| Drag | MET | J10/checks.json |';
  const check = (changes, report = grade) => canClose({ ...run, ...changes }, report, 'T6', 'r1', 'abc');
  assert.equal(check({}), true);
  for (const change of [{ dirty: true }, { task: 'T7' }, { runId: 'r2' }, { commit: 'def' }, { grep: 'J1' }, { verdict: 'FAIL' }, { mode: 'fast' }, { corrections: { ok: false, problems: ['C1'] } }])
    assert.equal(check(change), false);
  for (const bad of ['', 'Verdict: PASS', ...['PASS', 'T6', 'r1', 'abc', 'yes', 'MET'].map(s => grade.replace(s, 'FAIL'))])
    assert.equal(check({}, bad), false);
});

test('the map, skill index, recipes and Playwright titles agree one to one', async () => {
  const { readdirSync } = await import('node:fs');
  const root = '.claude/skills/verify-daybook/features';
  const read = path => readFileSync(path, 'utf8');
  const ids = journeysForTask(map).sort();
  const specs = readdirSync('verification/journeys').filter(f => f.endsWith('.spec.mjs'));
  const titles = specs.flatMap(f => [...read('verification/journeys/' + f).matchAll(/^test\(['"](J\w+) /gm)].map(m => m[1]));
  assert.ok(ids.length > 0);
  assert.deepEqual(ids, [...new Set(ids)]);
  assert.deepEqual(ids, titles.sort());
  const links = [...read(root + '/README.md').matchAll(/\]\(([-\w]+\.md)\).*?journey.sh (J\w+)/g)];
  assert.deepEqual(links.map(m => m[2]).sort(), ids);
  for (const [, file, id] of links) {
    const recipe = read(root + '/' + file);
    assert.ok(recipe.includes('journey.sh ' + id + '`'), file);
    assert.deepEqual(recipe.match(/^## .+$/gm), ['## Sub-features', '## How to get to it (user POV)', '## Driving it with Playwright', '## Gotchas']);
  }
});

test('both project skills are discoverable and require the completion gate', () => {
  for (const skill of ['verify-daybook', 'grade-daybook']) {
    const text = readFileSync('.agents/skills/' + skill + '/SKILL.md', 'utf8');
    assert.ok(text.startsWith('---\nname: ' + skill + '\n'));
    assert.ok(text.includes('npm run complete --'));
  }
});
