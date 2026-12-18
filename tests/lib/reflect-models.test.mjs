// Bounded state-space models (BFS) with delayed acks, failed-write recovery, counterexamples + real Node FS store race replay (V6).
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
  let [transitions, conflicts] = [0, 0];
  for (let i = 0; i < queue.length; i += 1) {
    const { state, depth, trace } = queue[i];
    const bad = check(state);
    if (bad) return { ok: false, states: visited.size, transitions, depth, conflicts, counterexample: { reason: bad, trace } };
    if (depth >= maxDepth) continue;
    for (const [label, next] of nextStates(state)) {
      transitions += 1;
      if (label.includes('409')) conflicts += 1;
      const key = JSON.stringify(next);
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ state: next, depth: depth + 1, trace: [...trace, label] });
    }
  }
  return { ok: true, states: visited.size, transitions, depth: maxDepth, conflicts, counterexample: null };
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

test('V6: bounded Completion model (depth 6) verifies per-occurrence isolation and catches series-keyed counterexample', (t) => {
  const init = { t1: { done: false, text: '' }, t2: { done: false, text: '' }, expect: { t1: '', t2: '' } };
  const inv = (s) => (s.t1.text !== s.expect.t1 || s.t2.text !== s.expect.t2 ? 'cross-occurrence contamination' : null);
  const good = bfs(init, 6, (s) => completionNext(s, false), inv);
  const bad = bfs(init, 6, (s) => completionNext(s, true), inv);
  t.diagnostic(`V6-Completion: states=${good.states} transitions=${good.transitions} depth=${good.depth} assumptions=2-occurrences-3-texts shortestCounterexample=${JSON.stringify(bad.counterexample)}`);
  assert.equal(good.ok, true);
  assert.ok(good.states > 20 && good.transitions > 100);
  assert.equal(bad.ok, false);
  assert.match(bad.counterexample.reason, /contamination/);
});

const ackSteps = (s, tab, sec, cur, blindLww) => {
  const req = cur.inFlight;
  const out = [[`${tab}:ack-fail`, { ...s, [tab]: { ...cur, inFlight: null, failed: true } }]];
  if (blindLww) {
    const nextSrv = { ...req.seenDoc, rev: s.srv.rev + 1, [sec]: req.val };
    out.push([`${tab}:lww-ack`, { ...s, srv: nextSrv, ack: { ...s.ack, [sec]: req.val }, [tab]: { seenRev: nextSrv.rev, seenDoc: nextSrv, draft: null, inFlight: null, failed: false } }]);
  } else if (req.baseRev === s.srv.rev) {
    const nextSrv = { ...s.srv, rev: s.srv.rev + 1, [sec]: req.val };
    out.push([`${tab}:cas-ack`, { ...s, srv: nextSrv, ack: { ...s.ack, [sec]: req.val }, [tab]: { seenRev: nextSrv.rev, seenDoc: nextSrv, draft: null, inFlight: null, failed: false } }]);
  } else {
    out.push([`${tab}:cas-409`, { ...s, [tab]: { ...cur, seenRev: s.srv.rev, seenDoc: { ...s.srv }, inFlight: null, failed: true } }]);
  }
  return out;
};

const twoTabNext = (s, blindLww = false) => {
  const out = [];
  for (const tab of ['tab1', 'tab2']) {
    const [sec, val, cur] = [tab === 'tab1' ? 'deep' : 'grid', tab === 'tab1' ? 'D1' : 'G1', s[tab]];
    if (!cur.inFlight) out.push([`${tab}:read`, { ...s, [tab]: { ...cur, seenRev: s.srv.rev, seenDoc: { ...s.srv } } }]);
    if (!cur.draft && !cur.inFlight) out.push([`${tab}:edit`, { ...s, [tab]: { ...cur, draft: val, failed: false } }]);
    if (cur.draft && !cur.inFlight) out.push([`${tab}:submit`, { ...s, [tab]: { ...cur, inFlight: { val: cur.draft, baseRev: cur.seenRev, seenDoc: cur.seenDoc }, failed: false } }]);
    if (cur.inFlight) out.push(...ackSteps(s, tab, sec, cur, blindLww));
  }
  return out;
};

test('V6: bounded Two-Tab Reflection model (depth 8, delayed ack & failed write) proves CAS and catches blind LWW', (t) => {
  const emptySrv = { rev: 0, deep: '', grid: '' };
  const init = {
    srv: emptySrv, ack: { deep: '', grid: '' },
    tab1: { seenRev: 0, seenDoc: emptySrv, draft: null, inFlight: null, failed: false },
    tab2: { seenRev: 0, seenDoc: emptySrv, draft: null, inFlight: null, failed: false },
  };
  const inv = (s) => {
    if ((s.ack.deep && s.srv.deep !== s.ack.deep) || (s.ack.grid && s.srv.grid !== s.ack.grid)) return 'lost acknowledged update';
    if ((s.tab1.failed && !s.tab1.draft) || (s.tab2.failed && !s.tab2.draft)) return 'failed draft lost';
    return null;
  };
  const good = bfs(init, 8, (s) => twoTabNext(s, false), inv);
  const bad = bfs(init, 8, (s) => twoTabNext(s, true), inv);
  t.diagnostic(`V6-TwoTab: states=${good.states} transitions=${good.transitions} depth=${good.depth} conflicts=${good.conflicts} assumptions=2-tabs-2-sections-delayed-ack shortestCounterexample=${JSON.stringify(bad.counterexample)}`);
  assert.equal(good.ok, true);
  assert.ok(good.states > 60 && good.transitions > 200 && good.conflicts > 0);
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

test('V6: bounded Practice model (depth 6) enforces immutable response wording and catches mutable lookup bug', (t) => {
  const init = { r0: null, r1: null, snap: null };
  const inv = (s) => {
    if (dueExperimentFor([s.r0, s.r1].filter(Boolean), '2026-12-20')) return 'unexpected rollover to day+2';
    if (s.snap && s.r1?.followup?.actionText !== s.snap) return 'response wording mutated after answer';
    return null;
  };
  const good = bfs(init, 6, (s) => practiceNext(s, false), inv);
  const bad = bfs(init, 6, (s) => practiceNext(s, true), inv);
  t.diagnostic(`V6-Practice: states=${good.states} transitions=${good.transitions} depth=${good.depth} assumptions=3-dates-2-wordings-4-states shortestCounterexample=${JSON.stringify(bad.counterexample)}`);
  assert.equal(good.ok, true);
  assert.ok(good.states >= 8);
  assert.equal(bad.ok, false);
  assert.match(bad.counterexample.reason, /mutated/);
});

test('V6: real temporary Node FS store rejects stale same-tick delayed write, recovers from failed save and restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-reflect-cas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [store1, range, tick] = [createFsStore({ dir, today: () => '2026-12-18' }), periodRange('day', '2026-12-18'), '2026-12-18T12:00:00.000Z'];
  const d1 = patchReviewSection(null, range, 'deep', { event: 'Tab1' }, tick);
  await store1.put('reviews', d1, { ifUpdated: 'none' });
  const d2 = patchReviewSection(d1, range, 'grid', { cells: [{ id: 'c1', title: '每日小记', prompt: '', text: 'Tab2' }] }, tick);
  const delayedStale = patchReviewSection(d1, range, 'deep', { event: 'Tab1-delayed' }, tick);
  await store1.put('reviews', d2, { ifUpdated: stampOfReview(d1) });
  await assert.rejects(() => store1.put('reviews', delayedStale, { ifUpdated: stampOfReview(d1) }), (e) => e.code === 'CONFLICT');
  await assert.rejects(() => store1.put('reviews', { ...d2, deep: { event: 123 } }, { ifUpdated: stampOfReview(d2) }));
  const store2 = createFsStore({ dir, today: () => '2026-12-18' });
  const latest = (await store2.list('reviews'))[0];
  await store2.put('reviews', patchReviewSection(latest, range, 'deep', { event: 'Tab1-merged' }, tick), { ifUpdated: stampOfReview(latest) });
  const final = (await store2.list('reviews'))[0];
  assert.equal(final.deep.event, 'Tab1-merged');
  assert.equal(final.grid.cells[0].text, 'Tab2');
});

const refreshSteps = (s, tab, field, val, staleFormBug) => {
  const cur = s[tab];
  const out = [[`${tab}:refresh`, { ...s, [tab]: { ...cur, latestRev: s.srv.rev } }]];
  if (!cur.draft) out.push([`${tab}:edit`, { ...s, [tab]: { ...cur, draft: { [field]: val }, form: { ...s.srv, [field]: val }, baseRev: cur.latestRev } }]);
  if (cur.draft) {
    const sentRev = staleFormBug ? cur.latestRev : cur.baseRev;
    if (sentRev === s.srv.rev) {
      const nextSrv = staleFormBug
        ? { ...cur.form, rev: s.srv.rev + 1 }
        : { ...s.srv, ...cur.draft, rev: s.srv.rev + 1 };
      out.push([`${tab}:save-ok`, { ...s, srv: nextSrv, ack: { ...s.ack, ...cur.draft }, [tab]: { latestRev: nextSrv.rev, draft: null, form: null, baseRev: null } }]);
    } else {
      out.push([`${tab}:save-409`, { ...s, [tab]: { ...cur, latestRev: s.srv.rev, baseRev: s.srv.rev } }]);
    }
  }
  return out;
};

test('F2: bounded Refresh + Same-Section Disjoint Edit model catches latestRev overwrite and proves baseStamp CAS', (t) => {
  const empty = { rev: 0, event: '', assumption: '' };
  const init = {
    srv: empty, ack: { event: '', assumption: '' },
    tab1: { latestRev: 0, draft: null, form: null, baseRev: null },
    tab2: { latestRev: 0, draft: null, form: null, baseRev: null },
  };
  const next = (bug) => (s) => [...refreshSteps(s, 'tab1', 'event', 'E1', bug), ...refreshSteps(s, 'tab2', 'assumption', 'A1', bug)];
  const inv = (s) => ((s.ack.event && s.srv.event !== s.ack.event) || (s.ack.assumption && s.srv.assumption !== s.ack.assumption) ? 'lost same-section update after refresh' : null);
  const [good, bad] = [bfs(init, 7, next(false), inv), bfs(init, 7, next(true), inv)];
  t.diagnostic(`F2-RefreshModel: states=${good.states} transitions=${good.transitions} conflicts=${good.conflicts} counterexample=${JSON.stringify(bad.counterexample)}`);
  assert.equal(good.ok, true);
  assert.ok(good.conflicts > 0);
  assert.equal(bad.ok, false);
  assert.match(bad.counterexample.reason, /lost same-section update/);
});
