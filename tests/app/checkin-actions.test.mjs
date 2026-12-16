// Check-in actions (T14): Apply / Undo / Dismiss of the Sunday check-in's proposal, across windows (D2) and when a write
// fails or a tab closes half-way (third grade D7/D8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBriefActions } from '../../js/app/brief-actions.js';
import { SUN, OK, harness, brief } from './brief-harness.mjs';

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

// T14 third grade D7/D8: Apply and Undo can be resumed. The claim carries the blocks (with their ids) and their undo, so a
// record left "applying" or "undoing" (a closed tab, a failed write) offers Apply / Undo again, and repeating them is harmless.
const sunday = async () => {
  const h = harness({ today: SUN, nowHour: 9 });
  await h.briefs.runDue();
  return h;
};
const W = 'weekly:2026-W51';
const failOn = (h, test) => ({ putIf: async (name, doc, s) => (test(doc) ? false : h.deps.putIf(name, doc, s)) });

test('D7: the final write of Apply fails: no "Added" toast; the record stays applying with its blocks and undo; Apply again finishes it without duplicates', async () => {
  const h = await sunday();
  const broken = createBriefActions({ ...h.deps, ...failOn(h, (d) => d.proposal?.status === 'applied') });
  await broken.apply(W);
  const p = brief(h.box, W).proposal;
  assert.equal(p.status, 'applying');
  assert.ok(p.writes.length > 0 && p.undo.length === p.writes.length);
  assert.ok(!h.box.toasts.some((t) => /^Added/.test(t)));
  const ids = h.box.state.items.map((i) => i.id).sort();
  await h.briefs.apply(W);
  assert.equal(brief(h.box, W).proposal.status, 'applied');
  assert.deepEqual(h.box.state.items.map((i) => i.id).sort(), ids, 'the same blocks, not a second set');
});

test('D7: a record left applying can be undone instead; one left undoing can be undone again', async () => {
  const h = await sunday();
  await createBriefActions({ ...h.deps, ...failOn(h, (d) => d.proposal?.status === 'applied') }).apply(W);
  await createBriefActions({ ...h.deps, ...failOn(h, (d) => d.proposal?.status === 'undone') }).undo(W);
  assert.equal(brief(h.box, W).proposal.status, 'undoing');
  await h.briefs.undo(W);
  assert.equal(brief(h.box, W).proposal.status, 'undone');
  assert.equal(h.box.state.items.length, 0);
});

test('D8: a removal that fails keeps the record undoing (not "Undone", no Regenerate) and says so; Undo again finishes', async () => {
  const h = await sunday();
  await h.briefs.apply(W);
  let fails = 1;
  const flaky = createBriefActions({ ...h.deps, remove: async (n, id) => (fails-- > 0 ? false : h.deps.remove(n, id)) });
  await flaky.undo(W);
  assert.equal(brief(h.box, W).proposal.status, 'undoing');
  assert.ok(h.box.toasts.some((t) => /could not be removed/.test(t)));
  assert.ok(h.box.state.items.length > 0);
  await h.briefs.undo(W);
  assert.equal(brief(h.box, W).proposal.status, 'undone');
  assert.equal(h.box.state.items.length, 0);
});

// T14 fourth grade D11: a resumed Apply writes only the blocks still missing, checked against today's data like a fresh
// Apply; blocks the first attempt saved (and the user may have edited since) are left alone.
const interruptAfterSaves = async (h) => createBriefActions({ ...h.deps, ...failOn(h, (d) => d.proposal?.status === 'applied') }).apply(W);
const interruptBeforeSaves = async (h) => createBriefActions({ ...h.deps, put: async (n, d) => (n === 'items' ? false : h.deps.put(n, d)) }).apply(W);
test('D11 P3: blocks saved by the interrupted Apply and edited since keep the edits when Apply is resumed', async () => {
  const h = await sunday();
  await interruptAfterSaves(h);
  const [first, ...rest] = h.box.state.items;
  await h.deps.put('items', { ...first, slot: 10, title: 'Moved by me' });
  await h.briefs.apply(W);
  assert.equal(brief(h.box, W).proposal.status, 'applied');
  assert.deepEqual(h.box.state.items.find((i) => i.id === first.id).title, 'Moved by me');
  assert.equal(h.box.state.items.length, 1 + rest.length);
});
test('D11 P2: a missing block that would now overlap a new task is not written; the card stays interrupted (Undo still there)', async () => {
  const h = await sunday();
  await interruptBeforeSaves(h);
  const [w0] = brief(h.box, W).proposal.writes;
  await h.deps.put('items', { id: 'dentist', title: 'Dentist', date: w0.date, slot: w0.slot, hours: 1, category: 'life', status: 'open', defers: [] });
  await h.briefs.apply(W);
  assert.equal(brief(h.box, W).proposal.status, 'applying');
  assert.deepEqual(h.box.state.items.map((i) => i.id), ['dentist']);
  assert.ok(h.box.toasts.some((t) => /^Not applied: overlap/.test(t)), h.box.toasts.join(' | '));
});
test('D11 P1: resumed after the block\'s hour has passed: not written, the reason is shown', async () => {
  const h = await sunday();
  await interruptBeforeSaves(h);
  const [w0] = brief(h.box, W).proposal.writes;
  h.box.state = { ...h.box.state, today: w0.date, nowHour: 22 };
  await h.briefs.apply(W);
  assert.equal(h.box.state.items.length, 0);
  assert.ok(h.box.toasts.some((t) => /today has passed/.test(t)), h.box.toasts.join(' | '));
});
test('D13: a final write that fails says so plainly (not "another window")', async () => {
  const h = await sunday();
  await interruptAfterSaves(h);
  assert.ok(h.box.toasts.some((t) => /could not be marked applied\. Apply again, or Undo/.test(t)), h.box.toasts.join(' | '));
});
