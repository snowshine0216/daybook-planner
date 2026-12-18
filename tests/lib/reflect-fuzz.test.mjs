// Seeded property-based fuzzing for V3 (completion), V4 (reflect sections & input), V5 (calendar/practice).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newItem, toggleDone } from '../../js/lib/model.js';
import { duplicateItem, newSeries, materializeMissing } from '../../js/lib/recurrence.js';
import { periodStats } from '../../js/lib/stats.js';
import { setCompletion, clearCompletion, hasCompletion } from '../../js/lib/completion.js';
import { patchReviewSection } from '../../js/lib/reviews.js';
import { reviewReflectError } from '../../js/lib/reflect-shapes.js';
import { createExperiment, dueExperimentFor, recordFollowup, periodExperiments } from '../../js/lib/practice.js';
import { DEFAULT_GRID_CELLS, cellsForReview, updateGridCell } from '../../js/lib/reflect-grid.js';
import { periodRange } from '../../js/lib/dates.js';
import { reflectDeepView } from '../../js/views/reflect-deep.js';

const SEED = 20261218;
const rng = (seed) => {
  let x = seed >>> 0;
  return () => { x = (Math.imul(1664525, x) + 1013904223) >>> 0; return x / 0x100000000; };
};
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const TEXTS = ['', '完成方案对比', '还没确认指标 🎯', 'e\u0301 组合字符\n第二行', '"quotes" <script>alert(1)</script>', '   trimmed   '];
const DATES = ['2024-02-28', '2024-02-29', '2025-02-28', '2026-03-08', '2026-11-01', '2026-12-31', '2027-01-01'];

// Independent UTC calendar +1 day reference (does not share js/lib/dates.js addDays).
const refNextDay = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
};

const applyEditOrDup = (op, r, items, ref, id, cur, now, idx) => {
  if (op === 'edit') {
    const [acc, unf] = [pick(r, TEXTS), pick(r, TEXTS)];
    items.set(id, setCompletion(cur, { accomplished: acc, unfinished: unf }, now));
    ref.set(id, { ...ref.get(id), acc: acc.trim(), unf: unf.trim() });
  } else if (op === 'clear') {
    items.set(id, clearCompletion(cur, now));
    ref.set(id, { ...ref.get(id), acc: '', unf: '' });
  } else if (op === 'dup') {
    const cid = `c-${idx}`;
    items.set(cid, duplicateItem(cur, { date: '2026-12-19' }, now, cid));
    ref.set(cid, { status: 'open', acc: '', unf: '', date: '2026-12-19' });
  }
};

const stepV3 = (r, items, ref, ops, idx) => {
  const op = pick(r, ['done', 'edit', 'clear', 'dup', 'recur', 'del']);
  ops.add(op);
  const id = pick(r, [...items.keys()]);
  const cur = items.get(id);
  const now = `2026-12-18T10:00:${String(idx % 60).padStart(2, '0')}Z`;
  if (op === 'done') {
    const nxt = toggleDone(cur, now);
    items.set(id, nxt);
    ref.set(id, { ...ref.get(id), status: nxt.status });
  } else if (op === 'recur' && cur.date) {
    const s = newSeries({ ...cur, startDate: cur.date, rule: { cadence: 'daily' } }, now, `rec-${idx}`);
    for (const m of materializeMissing([s], [...items.values()], cur.date, '2026-12-20', now, () => `m-${idx}-${Math.floor(r() * 9999)}`)) {
      items.set(m.id, m); ref.set(m.id, { status: 'open', acc: '', unf: '', date: m.date });
    }
  } else if (op === 'del' && items.size > 1) { items.delete(id); ref.delete(id); }
  else applyEditOrDup(op, r, items, ref, id, cur, now, idx);
};

const assertV3Ref = (items, ref) => {
  assert.equal(items.size, ref.size);
  for (const [id, exp] of ref) {
    const it = items.get(id);
    assert.equal(it.status, exp.status);
    assert.equal(it.completion?.accomplished ?? '', exp.acc);
    assert.equal(it.completion?.unfinished ?? '', exp.unf);
    assert.equal(hasCompletion(it), Boolean(exp.acc || exp.unf));
  }
  const expectedDone = [...ref.values()].filter((x) => x.date === '2026-12-18' && x.status === 'done').length;
  assert.equal(periodStats([...items.values()], { start: '2026-12-18', end: '2026-12-18' }).done, expectedDone);
};

test('V3: seeded completion fuzzing (420 cases, 1-20 ops) matches independent per-occurrence reference', () => {
  const r = rng(SEED);
  const ops = new Set();
  for (let c = 0; c < 420; c += 1) {
    const a = newItem({ title: 'A', date: '2026-12-18', slot: 9, hours: 1 }, '2026-12-18T00:00:00Z', 'a');
    const b = newItem({ title: 'B', date: '2026-12-18', slot: 10, hours: 1 }, '2026-12-18T00:00:00Z', 'b');
    const items = new Map([['a', a], ['b', b]]);
    const ref = new Map([['a', { status: 'open', acc: '', unf: '', date: '2026-12-18' }], ['b', { status: 'open', acc: '', unf: '', date: '2026-12-18' }]]);
    const steps = 1 + Math.floor(r() * 20);
    for (let s = 0; s < steps; s += 1) { stepV3(r, items, ref, ops, c * 30 + s); assertV3Ref(items, ref); }
  }
  assert.equal(ops.size, 6);
});

const stepV4 = (r, doc, ref, range, ops) => {
  const sec = pick(r, ['quick', 'deep', 'grid', 'retro']);
  ops.add(sec);
  const val = pick(r, TEXTS);
  if (sec === 'quick') {
    ref.wins = val;
    return patchReviewSection(doc, range, 'quick', { wins: val, blockers: ref.blockers, focus: ref.focus }, '2026-12-18T12:00:00Z');
  }
  if (sec === 'deep') {
    ref.event = val;
    return patchReviewSection(doc, range, 'deep', { event: val }, '2026-12-18T12:00:00Z');
  }
  if (sec === 'grid') {
    const cid = pick(r, ['c1', 'c4', 'c9']);
    ref.grid[cid] = val;
    return patchReviewSection(doc, range, 'grid', { cells: updateGridCell(doc?.grid?.cells, DEFAULT_GRID_CELLS, cid, { text: val }) }, '2026-12-18T12:00:00Z');
  }
  ref.nextMethod = val;
  return patchReviewSection(doc, range, 'retro', { nextMethod: val }, '2026-12-18T12:00:00Z');
};

const runV4Case = (r, range, ops) => {
  let doc = null;
  const ref = { wins: '', blockers: '', focus: '', event: '', grid: {}, nextMethod: '' };
  const steps = 1 + Math.floor(r() * 15);
  for (let s = 0; s < steps; s += 1) {
    doc = stepV4(r, doc, ref, range, ops);
    assert.equal(doc.wins, ref.wins);
    assert.equal(doc.deep?.event ?? '', ref.event);
    assert.equal(doc.retro?.nextMethod ?? '', ref.nextMethod);
    for (const [k, v] of Object.entries(ref.grid)) assert.equal(cellsForReview(doc)[Number(k.slice(1)) - 1].text, v);
    assert.equal(reviewReflectError(doc), null);
  }
};

test('V4: seeded reflect section fuzzing (420 cases) preserves siblings, escapes HTML and rejects oversized input', () => {
  const r = rng(SEED + 1);
  const range = periodRange('day', '2026-12-18');
  const ops = new Set();
  for (let c = 0; c < 420; c += 1) runV4Case(r, range, ops);
  assert.equal(ops.size, 4);
  const html = reflectDeepView({ range, review: { deep: { event: '<script>x</script>' } }, dayTasks: [], dueExperiment: null, tipState: { open: false }, status: null });
  assert.doesNotMatch(html, /<script>x<\/script>/);
  assert.equal(reviewReflectError({ deep: { event: 'a'.repeat(10000) } }), null);
  assert.ok(reviewReflectError({ deep: { event: 'a'.repeat(10001) } }));
});

const checkDateCase = (src, outcome, r) => {
  const [due, after] = [refNextDay(src), refNextDay(refNextDay(src))];
  const exp = createExperiment({ text: `行动-${src}`, sourceDate: src, sourceMode: 'deep' }, `${src}T22:00:00Z`);
  assert.equal(exp.dueDate, due);
  const rSrc = patchReviewSection(null, periodRange('day', src), 'experiment', exp, `${src}T22:00:00Z`);
  assert.equal(dueExperimentFor([rSrc], src), null);
  assert.equal(dueExperimentFor([rSrc], after), null);
  const found = dueExperimentFor([rSrc], due);
  assert.equal(found.text, `行动-${src}`);
  if (!outcome) { assert.equal(periodExperiments([rSrc], { start: due, end: due })[0].outcome, null); return; }
  const rDue = recordFollowup(null, periodRange('day', due), found, { outcome, note: pick(r, TEXTS) }, `${due}T12:00:00Z`);
  const editedSrc = patchReviewSection(rSrc, periodRange('day', src), 'experiment', { ...exp, text: '改写后' }, `${after}T00:00:00Z`);
  assert.equal(dueExperimentFor([editedSrc, rDue], due).followup.actionText, `行动-${src}`);
  assert.equal(periodExperiments([editedSrc, rDue], { start: due, end: due })[0].outcome, outcome);
};

test('V5: seeded calendar & boundary tests (420 cases + leap/year-end/DST) match independent UTC reference', () => {
  const r = rng(SEED + 2);
  const outcomes = [null, 'tried', 'not-tried', 'no-chance'];
  for (const d of DATES) for (const o of outcomes) checkDateCase(d, o, r);
  for (let c = 0; c < 420; c += 1) {
    const y = 2024 + Math.floor(r() * 4);
    const m = 1 + Math.floor(r() * 12);
    const maxD = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const d = 1 + Math.floor(r() * maxD);
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    checkDateCase(iso, pick(r, outcomes), r);
  }
});
