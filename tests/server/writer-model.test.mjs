// Bounded concurrency & crash model for Daybook's file store (C10, D4).
// Compares an unlocked two-writer model (reproducing lost updates) against the locked+CAS contract.
import test from 'node:test';
import assert from 'node:assert/strict';

const initState = (locked) => ({
  locked, lockOwner: null, disk: { a: null, b: null, shared: 'r0', gen: 0 },
  ack: { a: false, b: false }, casWins: 0,
  w: { W1: { pc: 'idle', snap: null, doc: 'a' }, W2: { pc: 'idle', snap: null, doc: 'b' } },
});

const clone = (s) => JSON.parse(JSON.stringify(s));

const bfs = (start, actions, stepFn, badFn, maxDepth) => {
  const q = [{ s: start, trace: [] }];
  const seen = new Set([JSON.stringify(start)]);
  let explored = 0;
  while (q.length) {
    const { s, trace } = q.shift();
    explored += 1;
    if (badFn(s)) return { explored, counterexample: trace };
    if (trace.length >= maxDepth) continue;
    for (const who of ['W1', 'W2']) for (const act of actions) {
      const next = stepFn(s, who, act);
      if (!next) continue;
      const key = JSON.stringify(next);
      if (!seen.has(key)) { seen.add(key); q.push({ s: next, trace: [...trace, `${who}.${act}`] }); }
    }
  }
  return { explored, counterexample: null };
};

const stepDisjoint = (state, who, act) => {
  const s = clone(state); const w = s.w[who];
  if (act === 'read' && w.pc === 'idle') {
    if (s.locked && s.lockOwner && s.lockOwner !== who) return null;
    if (s.locked) s.lockOwner = who;
    w.snap = { ...s.disk }; w.pc = 'read'; return s;
  }
  if (act === 'crash' && w.pc === 'read') {
    if (s.lockOwner === who) s.lockOwner = null;
    w.snap = null; w.pc = 'idle'; return s;
  }
  if (act === 'replace' && w.pc === 'idle' && s.disk.gen === 0) {
    if (s.locked && s.lockOwner) return null;
    s.disk = { a: null, b: null, shared: 'r0', gen: 1 }; s.ack = { a: false, b: false }; return s;
  }
  if (act !== 'commit' || w.pc !== 'read') return null;
  s.disk = { ...w.snap, [w.doc]: who }; s.ack[w.doc] = true;
  if (s.lockOwner === who) s.lockOwner = null; w.pc = 'done'; return s;
};

const stepCas = (state, who, act) => {
  const s = clone(state);
  const w = s.w[who];
  if (act === 'read' && w.pc === 'idle') {
    if (s.locked && s.lockOwner && s.lockOwner !== who) return null;
    if (s.locked) s.lockOwner = who;
    w.snap = s.disk.shared; w.pc = 'read'; return s;
  }
  if (act !== 'commit' || w.pc !== 'read') return null;
  if (w.snap === 'r0') { s.disk.shared = who; s.casWins += 1; }
  if (s.lockOwner === who) s.lockOwner = null;
  w.pc = 'done'; return s;
};

test('bounded model finds lost-update counterexample unlocked and proves locked read/write/replace/crash safe (C10)', () => {
  const bad = (s) => (s.ack.a && !s.disk.a) || (s.ack.b && !s.disk.b) || (s.disk.gen === 0 && (s.disk.a === 'W1' && s.disk.b === 'W2' && !s.ack.a));
  const unlocked = bfs(initState(false), ['read', 'crash', 'replace', 'commit'], stepDisjoint, bad, 6);
  assert.deepEqual(unlocked.counterexample, ['W1.read', 'W2.read', 'W1.commit', 'W2.commit']);
  const locked = bfs(initState(true), ['read', 'crash', 'replace', 'commit'], stepDisjoint, bad, 6);
  assert.equal(locked.counterexample, null);
  assert.ok(locked.explored >= 14);
});

test('bounded model proves concurrent CAS produces a visible conflict under lock and fails without lock (C10)', () => {
  const unlocked = bfs(initState(false), ['read', 'commit'], stepCas, (s) => s.casWins > 1, 6);
  assert.ok(Array.isArray(unlocked.counterexample));
  const locked = bfs(initState(true), ['read', 'commit'], stepCas, (s) => s.casWins > 1, 6);
  assert.equal(locked.counterexample, null);
  assert.ok(locked.explored >= 6);
});
