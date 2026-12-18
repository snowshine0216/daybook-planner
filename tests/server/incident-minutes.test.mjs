import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildTrace } from '../../js/lib/traces.js';
import { replayDaybookIncident, parseScheduleIncident, sanitizeScheduleIncident } from '../../scripts/incident-trace.mjs';
const root = new URL('../..', import.meta.url).pathname;

const scheduleFixture = () => {
  const input = { start: '2026-12-14', days: 1, dailyCapHours: 3, availability: { weekday: [[9, 12]] },
    pursuits: [{ id: 'private-id', scheduleType: 'recurring', cadence: 'daily', requiredDates: ['2026-12-14'], sessionMinutes: 30 }] };
  const block = { pursuitId: 'private-id', date: input.start, start: '09:00', minutes: 30 };
  const proposal = { blocks: [block, { ...block, start: '10:00' }], unscheduled: [{ pursuitId: 'private-id', minutes: 60, reason: 'private text' }] };
  return { input, proposal };
};

const tracePromotion = dir => {
  const { input, proposal } = scheduleFixture();
  const run = (id, value) => {
    const trace = buildTrace({ id, job: 'schedule.propose', at: '2026-12-14T00:00:00Z',
      request: { messages: [{ role: 'user', content: JSON.stringify(input) }] }, response: { text: JSON.stringify(value) } });
    writeFileSync(join(dir, 'traces', `${id}.jsonl`), [trace, { type: 'outcome', id, outcome: { validator: { ok: false, codes: ['recurring_duplicate'] } } }].map(JSON.stringify).join('\n') + '\n');
    return JSON.parse(execFileSync(process.execPath, ['scripts/trace-to-test.mjs', id, '--trace-dir', join(dir, 'traces'), '--out-dir', join(dir, 'out')],
      { cwd: root, encoding: 'utf8', env: { ...process.env, DAYBOOK_INCIDENT_CAPTURE: '1' } }));
  };
  return { proposal, run };
};

test('real offline CLI promotes minutes-only unscheduled trace and replays the captured violation', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-minutes-'));
  try {
    mkdirSync(join(dir, 'traces'));
    const { proposal, run } = tracePromotion(dir);
    const first = run('tr_minutes', proposal);
    const saved = readFileSync(first.path, 'utf8');
    const { incident } = JSON.parse(saved);
    assert.equal(first.created, true);
    assert.equal(parseScheduleIncident(incident).proposal.unscheduled[0].minutes, 60);
    assert.equal(replayDaybookIncident(incident).ok, true);
    assert.ok(!saved.includes('private'));
    assert.equal(run('tr_minutes', proposal).deduplicated, true);
    const explicit = run('tr_hours', { ...proposal, unscheduled: [{ ...proposal.unscheduled[0], hours: 1 }] });
    assert.equal(replayDaybookIncident(JSON.parse(readFileSync(explicit.path, 'utf8')).incident).ok, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('incident optional-field normalization preserves strict artifact and numeric validation', () => {
  const { input, proposal } = scheduleFixture();
  const raw = { input, proposal, expectedViolation: 'recurring_duplicate' };
  const safe = sanitizeScheduleIncident(raw);
  const entry = safe.proposal.unscheduled[0];
  const withHours = hours => ({ ...safe, proposal: { ...safe.proposal, unscheduled: [{ ...entry, hours }] } });
  assert.throws(() => parseScheduleIncident(withHours(undefined)), /invalid/);
  for (const hours of [null, 'private', NaN]) {
    assert.throws(() => sanitizeScheduleIncident(withHours(hours)), /invalid/);
  }
  assert.deepEqual(sanitizeScheduleIncident(withHours(undefined)), safe);
  assert.throws(() => sanitizeScheduleIncident({ ...raw, input: { ...input, days: undefined } }), /invalid/);
});
