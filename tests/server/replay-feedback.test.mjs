// Phase 6 tests (F03, F04, F05, Checkpoint 6a): fail-closed replay parsing, trace:to-test & recovery rehearsal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadReplay, parseReplayFile } from '../../server/replay.mjs';
import { buildTrace } from '../../js/lib/traces.js';
import { createFsStore } from '../../server/store-fs.mjs';
import { validateSchedule } from '../../js/lib/schedule.js';
import { sanitizeScheduleIncident, parseScheduleIncident, promoteDaybookIncident, replayDaybookIncident } from '../../scripts/incident-trace.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;

const sampleRawTrace = {
  id: 'tr_rec_01',
  scenario: 'recurrence-duplicate',
  expectedViolation: 'recurring_duplicate',
  notes: 'SECRET_NOTE_CANARY should never survive',
  input: {
    start: '2026-12-14', days: 2, dailyCapHours: 4,
    availability: { weekday: [['09:00', '12:00']], weekend: [] },
    pursuits: [{ id: 'real-habit-id', title: 'PRIVATE_CANARY personal habit', scheduleType: 'recurring', cadence: 'daily', requiredDates: ['2026-12-14', '2026-12-15'], sessionMinutes: 30 }],
  },
  proposal: {
    blocks: [
      { pursuitId: 'real-habit-id', date: '2026-12-14', startMin: 540, durationMin: 30 },
      { pursuitId: 'real-habit-id', date: '2026-12-14', startMin: 600, durationMin: 30 },
    ],
  },
};

test('F03: parseReplayFile accepts real recordings and fails closed on unknown fields or sensitive payloads', () => {
  const realEntries = loadReplay(join(ROOT, 'verification/journeys/replay'));
  assert.ok(realEntries.length > 0);
  const valid = { entries: [{ match: 'hello', body: { choices: [] } }] };
  assert.equal(parseReplayFile(valid).length, 1);
  assert.throws(() => parseReplayFile({ ...valid, extra: 1 }), /unknown replay file field/);
  assert.throws(() => parseReplayFile({ entries: [{ match: 'x', body: {}, rawNotes: 'nope' }] }), /unknown replay field/);
  assert.throws(() => parseReplayFile({ entries: [{ match: 'x', body: { text: 'PRIVATE_CANARY' } }] }), /sensitive payload/);
});

test('F04 & 6a: trace:to-test strips canaries, deduplicates fixtures and blocks gold writes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-f04-'));
  try {
    mkdirSync(join(dir, 'traces'), { recursive: true });
    writeFileSync(join(dir, 'traces/2026-12-17.jsonl'), `${JSON.stringify(buildTrace({id:sampleRawTrace.id,job:'schedule.propose',at:'2026-12-17T00:00:00Z',request:{messages:[{role:'user',content:JSON.stringify(sampleRawTrace.input)}]},response:{text:JSON.stringify(sampleRawTrace.proposal)}}))}\n${JSON.stringify({type:'outcome',id:sampleRawTrace.id,outcome:{validator:{ok:false,codes:['recurring_duplicate']}}})}\n`);
    const outDir = join(dir, 'incidents');
    const runCli = () => JSON.parse(execFileSync(process.execPath, ['scripts/trace-to-test.mjs', 'tr_rec_01', '--trace-dir', join(dir, 'traces'), '--out-dir', outDir], { cwd: ROOT, encoding: 'utf8' }));
    const [first, second] = [runCli(), runCli()];
    assert.equal(first.created, true);
    assert.equal(second.deduplicated, true);
    assert.equal(first.id, second.id);
    assert.equal(readdirSync(outDir).length, 1);
    const savedText = readFileSync(first.path, 'utf8');
    assert.ok(!savedText.includes('PRIVATE_CANARY') && !savedText.includes('SECRET_NOTE_CANARY') && !savedText.includes('real-habit-id'));
    const { incident } = JSON.parse(savedText);
    assert.throws(() => promoteDaybookIncident(incident, join(dir, 'evals/gold')), /evals\/gold/);
    assert.throws(() => parseScheduleIncident({ ...incident, extra: true }), /unknown incident field/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('F04: replaying sanitized recurrence incident fails before repair and passes after repair', () => {
  const incident = sanitizeScheduleIncident(sampleRawTrace);
  const brokenValidator = (i, p) => validateSchedule(i, p).filter((v) => v.code !== 'recurring_duplicate');
  assert.equal(replayDaybookIncident(incident, brokenValidator).ok, false);
  assert.equal(replayDaybookIncident(incident, validateSchedule).ok, true);
});

test('F05: disabling DAYBOOK_INCIDENT_CAPTURE emits zero fixtures while store data stays intact', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-f05-'));
  try {
    const store = createFsStore({ dir, today: () => '2026-12-17' });
    await store.put('items', { id: 'keep-1', title: 'Intact item' });
    assert.equal(sanitizeScheduleIncident(sampleRawTrace, { enabled: false }), null);
    const out = execFileSync(process.execPath, ['scripts/trace-to-test.mjs', 'tr_rec_01'], {
      cwd: ROOT, encoding: 'utf8', env: { ...process.env, DAYBOOK_INCIDENT_CAPTURE: '0' },
    });
    assert.match(out, /DISABLED/);
    assert.deepEqual((await store.list('items')).map((x) => x.id), ['keep-1']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
