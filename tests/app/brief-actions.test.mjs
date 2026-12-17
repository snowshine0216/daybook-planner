// Brief actions (T14) on a fake store and gateway: due briefs run once per period (a pending record is written first),
// one tab claims a period (M4), and regenerate replaces the current period's record only. Check-in actions: checkin-actions.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBriefActions } from '../../js/app/brief-actions.js';
import { WED, SUN, OK, harness, brief } from './brief-harness.mjs';

test('runDue on a weekday morning: one brief.morning call, a pending record first, then the ready brief; no note text sent', async () => {
  const { box, briefs } = harness();
  await briefs.runDue();
  assert.deepEqual(box.calls.map((c) => c.job), ['brief.morning']);
  assert.deepEqual(box.writes.filter(([c]) => c === 'briefs').map(([, id, st]) => [id, st]), [['morning:2026-12-16', 'pending'], ['morning:2026-12-16', 'ready']]);
  assert.equal(brief(box, 'morning:2026-12-16').text, 'Have a good day.');
  assert.ok(!JSON.stringify(box.calls).includes('SECRET'));
  await briefs.runDue();
  assert.equal(box.calls.length, 1, 'once per period');
});

test('runDue waits for every collection to load, and does nothing before 06:00', async () => {
  const early = harness({ nowHour: 5 });
  await early.briefs.runDue();
  const loading = harness();
  loading.box.state = { ...loading.box.state, loaded: ['items'] };
  await loading.briefs.runDue();
  assert.equal(early.box.calls.length + loading.box.calls.length, 0);
});

test('two runDue calls at once still make one call (the second sees the run in progress)', async () => {
  const { box, briefs } = harness();
  await Promise.all([briefs.runDue(), briefs.runDue()]);
  assert.equal(box.calls.length, 1);
});

test('regenerate replaces the same record (still one per period) and makes a new call', async () => {
  const { box, briefs } = harness({ results: [OK('First.'), OK('Second.', 'tr_2')] });
  await briefs.runDue();
  await briefs.regenerate('morning');
  assert.equal(box.state.briefs.length, 1);
  assert.equal(brief(box, 'morning:2026-12-16').text, 'Second.');
  assert.equal(box.calls.length, 2);
});

test('the proactive switches in settings turn a kind off; the pending record already holds the facts', async () => {
  const off = harness();
  off.box.state = { ...off.box.state, settings: [{ id: 'proactive', morning: false }] };
  await off.briefs.runDue();
  assert.equal(off.box.calls.length, 0);
  const { box, briefs } = harness();
  await briefs.runDue();
  const [pending] = box.docs.filter((d) => d.status === 'pending');
  assert.equal(pending.facts.kind, 'morning');
  assert.equal(pending.facts.goals[0].title, 'Thesis');
});

test('M4: two tabs at the same tick: only the tab that claims the period first calls the model', async () => {
  const server = { briefs: [] };
  const [a, b] = [harness({ server }), harness({ server })];
  await Promise.all([a.briefs.runDue(), b.briefs.runDue()]);
  assert.equal(a.box.calls.length + b.box.calls.length, 1);
  assert.deepEqual(server.briefs.map((x) => [x.id, x.status]), [['morning:2026-12-16', 'ready']]);
});

test('M4: a tab whose copy is stale does not claim (no call), and a record changed during the call is not overwritten', async () => {
  const server = { briefs: [{ id: 'morning:2026-12-16', kind: 'morning', status: 'ready', updatedAt: 'by-the-other-tab' }] };
  const stale = harness({ server });
  await stale.briefs.runDue();
  assert.equal(stale.box.calls.length, 0);
  const changed = { id: 'weekly:2026-W51', kind: 'weekly', status: 'ready', updatedAt: 'applied-elsewhere', proposal: { status: 'applied' } };
  const srv = { briefs: [] };
  const slow = harness({ server: srv, today: SUN, nowHour: 9, onCall: (job) => { if (job === 'brief.weekly') srv.briefs = [changed]; } });
  await slow.briefs.runDue();
  assert.equal(slow.box.calls.length, 2);
  assert.deepEqual(srv.briefs.find((x) => x.id === 'weekly:2026-W51'), changed);
});

test('N7: a failing write does not leave the kind marked running', async () => {
  const { box, deps } = harness();
  const failing = createBriefActions({ ...deps, putIf: async () => { throw new Error('disk full'); } });
  await assert.rejects(failing.runDue());
  assert.equal(box.state.briefRunning.morning, false);
});

// T14 re-grade D1: Monday still shows last week's check-in (N2); regenerating it must not take this week's check-in period.
test('D1: regenerate only replaces the record of the current period; never a check-in from an earlier week, never an applied one', async () => {
  const { box, briefs } = harness({ today: SUN, nowHour: 9 });
  await briefs.runDue();
  box.state = { ...box.state, today: '2026-12-21' };
  await briefs.regenerate('weekly');
  assert.deepEqual(box.state.briefs.filter((b) => b.kind === 'weekly').map((b) => b.id), ['weekly:2026-W51']);
  box.state = { ...box.state, today: SUN };
  await briefs.apply('weekly:2026-W51');
  const calls = box.calls.length;
  await briefs.regenerate('weekly');
  assert.equal(box.calls.length, calls, 'an applied check-in keeps its undo');
});

// T14 re-grade D2: two windows on the same check-in. Apply / Undo / Dismiss claim the record first (conditional write).
