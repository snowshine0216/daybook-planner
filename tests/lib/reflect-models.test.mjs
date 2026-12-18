// Bounded state-space models (BFS) with planted counterexamples + real Node FS store race replay (V6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFsStore } from '../../server/store-fs.mjs';
import { periodRange } from '../../js/lib/dates.js';
import { patchReviewSection, stampOfReview } from '../../js/lib/reviews.js';
import { createExperiment, dueExperimentFor, recordFollowup } from '../../js/lib/practice.js';

const bfs = (init, maxDepth, nextStates, check) => {
  const visited = new Set([JSON.stringify(init)]);
  const queue = [{ state: init, depth: 0, trace: [] }];
  let transitions = 0;
  for (let i = 0; i < queue.length; i += 1) {
    const { state, depth, trace } = queue[i];
    const bad = check(state);
    if (bad) return { ok: false, states: visited.size, transitions, counterexample: { reason: bad, trace } };
    if (depth >= maxDepth) continue;
    for (const [label, next] of nextStates(state)) {
      transitions += 1;
      const key = JSON.stringify(next);
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ state: next, depth: depth + 1, trace: [...trace, label] });
    }
  }
  return { ok: true, states: visited.size, transitions, counterexample: null };
};

const completionNext = (s, bugSeriesKey = false) => {
  const out = [];
  for (const k of ['t1', 't2']) {
    const cur = s[k];
    out.push([`toggle:${k}`, { ...s, [k]: { ...cur, done: !cur.done } }]);
    for (const txt of ['', 'A', 'B']) {
      if (bugSeriesKey) out.push([`edit:${k}:${txt}`, { t1: { ...s.t1, text: txt }, t2: { ...s.t2, text: txt }, expect: { ...s.expect, [k]: txt } }]);
      else out.push([`edit:${k}:${txt}`, { ...s, [k]: { ...cur, text: txt }, expect: { ...s.expect, [k]: txt } }]);
    }
  }
  return out;
};

test('V6: bounded Completion model (depth 6) verifies per-occurrence isolation and catches series-keyed counterexample', () => {
  const init = { t1: { done: false, text: '' }, t2: { done: false, text: '' }, expect: { t1: '', t2: '' } };
  const inv = (s) => (s.t1.text !== s.expect.t1 || s.t2.text !== s.expect.t2 ? 'cross-occurrence contamination' : null);
  const good = bfs(init, 6, (s) => completionNext(s, false), inv);
  assert.equal(good.ok, true);
  assert.ok(good.states > 20 && good.transitions > 100);
  const bad = bfs(init, 6, (s) => completionNext(s, true), inv);
  assert.equal(bad.ok, false);
  assert.match(bad.counterexample.reason, /contamination/);
});

const submitStep = (s, tab, sec, cur, blindLww) => {
  if (blindLww) {
    const nextSrv = { ...cur.seenDoc, rev: s.srv.rev + 1, [sec]: cur.draft };
    return [`${tab}:lww`, { ...s, srv: nextSrv, ack: { ...s.ack, [sec]: cur.draft }, [tab]: { seenRev: nextSrv.rev, seenDoc: nextSrv, draft: null } }];
  }
  if (cur.seenRev === s.srv.rev) {
    const nextSrv = { ...s.srv, rev: s.srv.rev + 1, [sec]: cur.draft };
    return [`${tab}:cas-ok`, { ...s, srv: nextSrv, ack: { ...s.ack, [sec]: cur.draft }, [tab]: { seenRev: nextSrv.rev, seenDoc: nextSrv, draft: null } }];
  }
  return [`${tab}:cas-409`, { ...s, [tab]: { ...cur, seenRev: s.srv.rev, seenDoc: { ...s.srv }, conflict: true } }];
};

const twoTabNext = (s, blindLww = false) => {
  const out = [];
  for (const tab of ['tab1', 'tab2']) {
    const [sec, val, cur] = [tab === 'tab1' ? 'deep' : 'grid', tab === 'tab1' ? 'D1' : 'G1', s[tab]];
    out.push([`${tab}:read`, { ...s, [tab]: { ...cur, seenRev: s.srv.rev, seenDoc: { ...s.srv } } }]);
    if (!cur.draft) out.push([`${tab}:edit`, { ...s, [tab]: { ...cur, draft: val } }]);
    else out.push(submitStep(s, tab, sec, cur, blindLww));
  }
  return out;
};

test('V6: bounded Two-Tab Reflection model (depth 8) proves CAS prevents lost updates and catches blind LWW', () => {
  const emptySrv = { rev: 0, deep: '', grid: '' };
  const init = {
    srv: emptySrv, ack: { deep: '', grid: '' },
    tab1: { seenRev: 0, seenDoc: emptySrv, draft: null, conflict: false },
    tab2: { seenRev: 0, seenDoc: emptySrv, draft: null, conflict: false },
  };
  const inv = (s) => ((s.ack.deep && s.srv.deep !== s.ack.deep) || (s.ack.grid && s.srv.grid !== s.ack.grid) ? 'lost acknowledged update' : null);
  const good = bfs(init, 8, (s) => twoTabNext(s, false), inv);
  assert.equal(good.ok, true);
  assert.ok(good.states > 30 && good.transitions > 100);
  const bad = bfs(init, 8, (s) => twoTabNext(s, true), inv);
  assert.equal(bad.ok, false);
  assert.match(bad.counterexample.reason, /lost acknowledged update/);
});

const practiceNext = (s, bugMutable = false) => {
  const out = [];
  for (const w of ['W1', 'W2']) {
    const exp = createExperiment({ text: w, sourceDate: '2026-12-18' }, '2026-12-18T10:00:00Z');
    const r0 = patchReviewSection(s.r0, periodRange('day', '2026-12-18'), 'experiment', exp, '2026-12-18T10:00:00Z');
    const r1 = bugMutable && s.r1?.followup ? { ...s.r1, followup: { ...s.r1.followup, actionText: w } } : s.r1;
    out.push([`setExp:${w}`, { ...s, r0, r1 }]);
  }
  const due = dueExperimentFor([s.r0, s.r1].filter(Boolean), '2026-12-19');
  if (due) {
    for (const o of ['tried', 'not-tried', 'no-chance']) {
      const r1 = recordFollowup(s.r1, periodRange('day', '2026-12-19'), due, { outcome: o }, '2026-12-19T10:00:00Z');
      out.push([`ans:${o}`, { ...s, r1, snap: s.snap ?? due.text }]);
    }
  }
  return out;
};

test('V6: bounded Practice model (depth 6) enforces immutable response wording and catches mutable lookup bug', () => {
  const init = { r0: null, r1: null, snap: null };
  const inv = (s) => {
    const due20 = dueExperimentFor([s.r0, s.r1].filter(Boolean), '2026-12-20');
    if (due20) return 'unexpected rollover to day+2';
    if (s.snap && s.r1?.followup?.actionText !== s.snap) return 'response wording mutated after answer';
    return null;
  };
  const good = bfs(init, 6, (s) => practiceNext(s, false), inv);
  assert.equal(good.ok, true);
  assert.ok(good.states >= 8);
  const bad = bfs(init, 6, (s) => practiceNext(s, true), inv);
  assert.equal(bad.ok, false);
  assert.match(bad.counterexample.reason, /mutated/);
});

test('V6: real temporary Node FS store rejects stale same-tick write with CONFLICT and recovers across restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-reflect-cas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [store1, range, tick] = [createFsStore({ dir, today: () => '2026-12-18' }), periodRange('day', '2026-12-18'), '2026-12-18T12:00:00.000Z'];
  const d1 = patchReviewSection(null, range, 'deep', { event: 'Tab1' }, tick);
  await store1.put('reviews', d1, { ifUpdated: 'none' });
  const d2 = patchReviewSection(d1, range, 'grid', { cells: [{ id: 'c1', title: '每日小记', prompt: '', text: 'Tab2' }] }, tick);
  await store1.put('reviews', d2, { ifUpdated: stampOfReview(d1) });
  await assert.rejects(() => store1.put('reviews', patchReviewSection(d1, range, 'deep', { event: 'Stale' }, tick), { ifUpdated: stampOfReview(d1) }), (e) => e.code === 'CONFLICT');
  const store2 = createFsStore({ dir, today: () => '2026-12-18' });
  const latest = (await store2.list('reviews'))[0];
  await store2.put('reviews', patchReviewSection(latest, range, 'deep', { event: 'Tab1-merged' }, tick), { ifUpdated: stampOfReview(latest) });
  const final = (await store2.list('reviews'))[0];
  assert.equal(final.deep.event, 'Tab1-merged');
  assert.equal(final.grid.cells[0].text, 'Tab2');
});
