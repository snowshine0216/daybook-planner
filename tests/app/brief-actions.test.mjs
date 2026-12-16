// Brief actions (T14) on a fake store and gateway: due briefs run once per period (a pending record is written first),
// regenerate replaces the same record, and the Sunday check-in's proposal applies, undoes and dismisses like the coach's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBriefActions } from '../../js/app/brief-actions.js';

const WED = '2026-12-16';
const SUN = '2026-12-20';
const P1 = { id: 'p1', goalId: 'g1', milestoneId: null, title: 'Write chapter 1', effortHours: 12, deadline: '2027-01-31', minSession: 1, maxSession: 2, prerequisites: [], status: 'active' };
const ALL = ['items', 'notes', 'goals', 'reviews', 'pursuits', 'availability', 'milestones', 'weekTargets', 'roadmaps', 'chats', 'briefs', 'settings'];
const OK = (text, id = 'tr_1') => ({ ok: true, id, traceId: 'pl_1', ms: 5, json: { text } });

const harness = ({ today = WED, nowHour = 8, results = [OK('Have a good day.')], server = null, onCall = () => {} } = {}) => {
  const box = { state: { today, nowHour, items: [], notes: [{ id: 'n', date: today, text: 'SECRET' }], goals: [{ id: 'g1', kind: 'outcome', title: 'Thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6 }],
    pursuits: [P1], milestones: [], weekTargets: [{ weekKey: '2026-W52', pursuitId: 'p1', hours: 3 }], availability: [], briefs: [], settings: [], planCap: 3, briefModel: 'deepseek-flash', loaded: ALL },
  calls: [], outcomes: [], toasts: [], writes: [] };
  const queue = [...results];
  let n = 0;
  const colls = (name, f) => { box.state = { ...box.state, [name]: f(box.state[name]) }; };
  const deps = {
    getState: () => box.state,
    setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (name, doc) => {
      box.writes.push([name, doc.id, doc.status]);
      box.docs = [...(box.docs ?? []), doc];
      if (server?.[name]) server[name] = [...server[name].filter((d) => d.id !== doc.id), doc];
      colls(name, (l) => [...l.filter((d) => d.id !== doc.id), doc]);
      return true;
    },
    remove: async (name, id) => { colls(name, (l) => l.filter((d) => d.id !== id)); return true; },
    // Compare-and-swap against the "server" (shared between tabs when given); the tab's own copy follows on success.
    putIf: async (name, doc, ifUpdated) => {
      const srv = server ?? box.state;
      const cur = srv[name].find((d) => d.id === doc.id);
      if ((cur ? String(cur.rev ?? cur.updatedAt ?? '') : 'none') !== ifUpdated) return false;
      return deps.put(name, doc);
    },
    toast: (m) => box.toasts.push(m), makeId: (p) => `${p}-${++n}`, now: () => `${box.state.today}T0${box.state.nowHour === 8 ? 0 : 1}:00:00.000Z`, // a fixed clock: stamps must not rely on time
    llm: { call: async (job, body) => { box.calls.push({ job, body }); onCall(job); return queue.length > 1 ? queue.shift() : queue[0]; },
      outcome: async (id, o) => { box.outcomes.push([id, o]); return true; } },
  };
  return { box, deps, briefs: createBriefActions(deps) };
};
const brief = (box, id) => box.state.briefs.find((b) => b.id === id);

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

test('Sunday: the check-in proposal applies next week as items, undo removes them, outcomes recorded', async () => {
  const { box, briefs } = harness({ today: SUN, nowHour: 9, results: [OK('Have a good day.'), OK('Next week asks for 3h.', 'tr_w')] });
  await briefs.runDue();
  assert.deepEqual(box.calls.map((c) => c.job), ['brief.morning', 'brief.weekly']);
  const w = brief(box, 'weekly:2026-W51');
  assert.equal(w.proposal.status, 'proposed');
  assert.equal(box.state.items.length, 0, 'nothing written before Apply');
  await briefs.apply(w.id);
  assert.equal(brief(box, w.id).proposal.status, 'applied');
  assert.equal(box.state.items.reduce((a, i) => a + i.hours, 0), 3);
  assert.ok(box.state.items.every((i) => i.pursuitId === 'p1' && i.date >= '2026-12-21'));
  await briefs.undo(w.id);
  assert.equal(box.state.items.length, 0);
  assert.equal(brief(box, w.id).proposal.status, 'undone');
  assert.deepEqual(box.outcomes.filter(([id, o]) => id === 'tr_w' && o.user).map(([, o]) => o.user.action), ['applied', 'undone']);
});

test('dismiss marks the check-in proposal dismissed and writes no items', async () => {
  const { box, briefs } = harness({ today: SUN, nowHour: 9 });
  await briefs.runDue();
  await briefs.dismiss('weekly:2026-W51');
  assert.equal(brief(box, 'weekly:2026-W51').proposal.status, 'dismissed');
  assert.equal(box.state.items.length, 0);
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
test('D2: the second window cannot apply (or dismiss) a check-in the first already applied', async () => {
  const server = { briefs: [] };
  const a = harness({ server, today: SUN, nowHour: 9 });
  await a.briefs.runDue();
  const b = harness({ server, today: SUN, nowHour: 9 });
  b.box.state = { ...b.box.state, briefs: server.briefs };
  await a.briefs.apply('weekly:2026-W51');
  await b.briefs.apply('weekly:2026-W51');
  await b.briefs.dismiss('weekly:2026-W51');
  assert.ok(a.box.state.items.length > 0);
  assert.equal(b.box.writes.filter(([c]) => c === 'items').length, 0, 'no blocks from the second window');
  assert.equal(server.briefs.find((x) => x.id === 'weekly:2026-W51').proposal.status, 'applied');
  await a.briefs.undo('weekly:2026-W51');
  assert.equal(a.box.state.items.length, 0);
  assert.equal(server.briefs.find((x) => x.id === 'weekly:2026-W51').proposal.status, 'undone');
});
