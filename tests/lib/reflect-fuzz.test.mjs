// Seeded property-based fuzzing for V3 (completion), V4 (reflect sections, labels & reload), V5 (calendar/TZ/ISO-week).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newItem, toggleDone } from '../../js/lib/model.js';
import { duplicateItem, newSeries, materializeMissing } from '../../js/lib/recurrence.js';
import { periodStats } from '../../js/lib/stats.js';
import { setCompletion, clearCompletion, hasCompletion, completionDateOf } from '../../js/lib/completion.js';
import { patchReviewSection } from '../../js/lib/reviews.js';
import { reviewReflectError } from '../../js/lib/reflect-shapes.js';
import { createExperiment, dueExperimentFor, recordFollowup, periodExperiments } from '../../js/lib/practice.js';
import { DEFAULT_GRID_CELLS, cellsForReview, updateGridCell, buildGridTemplateDoc } from '../../js/lib/reflect-grid.js';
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

// Independent UTC calendar +1 day & Monday-start ISO week bounds (does not share js/lib/dates.js).
const utcIso = (dt) => `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
const refNextDay = (iso) => { const [y, m, d] = iso.split('-').map(Number); return utcIso(new Date(Date.UTC(y, m - 1, d + 1))); };
const refIsoWeek = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const monOff = (dt.getUTCDay() + 6) % 7;
  return { start: utcIso(new Date(Date.UTC(y, m - 1, d - monOff))), end: utcIso(new Date(Date.UTC(y, m - 1, d - monOff + 6))) };
};
const tzDateOf = (tz) => (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

const applyV3Mutation = (op, r, items, ref, id, cur, now, idx, clip) => {
  if (op === 'edit') {
    const [acc, unf] = [pick(r, TEXTS), pick(r, TEXTS)];
    items.set(id, setCompletion(cur, { accomplished: acc, unfinished: unf }, now));
    ref.set(id, { ...ref.get(id), acc: acc.trim(), unf: unf.trim() });
  } else if (op === 'clear') {
    items.set(id, clearCompletion(cur, now));
    ref.set(id, { ...ref.get(id), acc: '', unf: '' });
  } else if (op === 'copy') {
    clip.item = JSON.parse(JSON.stringify(cur));
  } else if (op === 'dup' || op === 'paste') {
    const src = op === 'paste' && clip.item ? clip.item : cur;
    const cid = `${op}-${idx}`;
    items.set(cid, duplicateItem(src, { date: '2026-12-19' }, now, cid));
    ref.set(cid, { status: 'open', acc: '', unf: '', date: '2026-12-19' });
  }
};

const stepV3 = (r, items, ref, ops, idx, clip) => {
  const op = pick(r, ['done', 'skip', 'edit', 'clear', 'copy', 'dup', 'paste', 'recur', 'del']);
  ops.add(op);
  const [id, now] = [pick(r, [...items.keys()]), `2026-12-18T10:00:${String(idx % 60).padStart(2, '0')}Z`];
  const [cur, prevRef] = [items.get(id), ref.get(id)];
  if (op === 'done' || op === 'skip') {
    const nextStatus = prevRef.status === 'done' ? 'open' : 'done';
    items.set(id, toggleDone(cur, now));
    ref.set(id, { ...prevRef, status: nextStatus });
  } else if (op === 'recur' && cur.date) {
    const s = newSeries({ ...cur, startDate: cur.date, rule: { cadence: 'daily' } }, now, `rec-${idx}`);
    for (const m of materializeMissing([s], [...items.values()], cur.date, '2026-12-20', now, () => `m-${idx}-${Math.floor(r() * 9999)}`)) {
      items.set(m.id, m); ref.set(m.id, { status: 'open', acc: '', unf: '', date: m.date });
    }
  } else if (op === 'del' && items.size > 1) { items.delete(id); ref.delete(id); }
  else applyV3Mutation(op, r, items, ref, id, cur, now, idx, clip);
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

test('V3: seeded completion fuzzing (420 cases, 9 ops incl. independent copy/paste & skip) matches reference', () => {
  const [r, ops] = [rng(SEED), new Set()];
  for (let c = 0; c < 420; c += 1) {
    const a = newItem({ title: 'A', date: '2026-12-18', slot: 9, hours: 1 }, '2026-12-18T00:00:00Z', 'a');
    const b = newItem({ title: 'B', date: '2026-12-18', slot: 10, hours: 1 }, '2026-12-18T00:00:00Z', 'b');
    const items = new Map([['a', a], ['b', b]]);
    const ref = new Map([['a', { status: 'open', acc: '', unf: '', date: '2026-12-18' }], ['b', { status: 'open', acc: '', unf: '', date: '2026-12-18' }]]);
    const clip = { item: null };
    const steps = 1 + Math.floor(r() * 20);
    for (let s = 0; s < steps; s += 1) { stepV3(r, items, ref, ops, c * 30 + s, clip); assertV3Ref(items, ref); }
  }
  assert.equal(ops.size, 9);
});

const stepV4 = (r, state, ops, idx) => {
  const [date, op, val] = [pick(r, ['2026-12-17', '2026-12-18', '2026-12-19']), pick(r, ['quick', 'deep', 'grid-text', 'grid-custom', 'retro', 'reload']), pick(r, TEXTS)];
  ops.add(op);
  if (op === 'reload') { state.docs = new Map(JSON.parse(JSON.stringify([...state.docs]))); return; }
  const range = periodRange('day', date);
  const [doc, ref] = [state.docs.get(date) ?? null, state.refs.get(date)];
  if (op === 'quick') { ref.wins = val; state.docs.set(date, patchReviewSection(doc, range, 'quick', { wins: val, blockers: '', focus: '' }, '2026-12-18T12:00:00Z')); }
  else if (op === 'deep') { ref.event = val; state.docs.set(date, patchReviewSection(doc, range, 'deep', { event: val }, '2026-12-18T12:00:00Z')); }
  else if (op === 'retro') { ref.nextMethod = val; state.docs.set(date, patchReviewSection(doc, range, 'retro', { nextMethod: val }, '2026-12-18T12:00:00Z')); }
  else if (op === 'grid-text') {
    const cells = updateGridCell(doc?.grid?.cells, state.tpl, 'c1', { text: val });
    ref.c1Text = val; ref.c1Title = cells[0].title;
    state.docs.set(date, patchReviewSection(doc, range, 'grid', { cells }, '2026-12-18T12:00:00Z'));
  } else {
    const title = `标准-${idx}`;
    const cells = updateGridCell(doc?.grid?.cells, state.tpl, 'c1', { title, prompt: `问-${idx}`, custom: true });
    ref.c1Title = title; state.tpl = buildGridTemplateDoc(cells, '2026-12-18T12:00:00Z').cells;
    state.docs.set(date, patchReviewSection(doc, range, 'grid', { cells }, '2026-12-18T12:00:00Z'));
  }
};

const assertV4State = (state) => {
  for (const [date, ref] of state.refs) {
    const doc = state.docs.get(date);
    if (!doc) continue;
    assert.equal(doc.wins, ref.wins);
    assert.equal(doc.deep?.event ?? '', ref.event);
    assert.equal(doc.retro?.nextMethod ?? '', ref.nextMethod);
    if (ref.c1Title) assert.equal(cellsForReview(doc, state.tpl)[0].title, ref.c1Title);
    if (ref.c1Text !== null) assert.equal(cellsForReview(doc, state.tpl)[0].text, ref.c1Text);
    assert.equal(reviewReflectError(doc), null);
  }
};

test('V4: seeded multi-date reflect fuzzing (420 cases, grid customization & reload) preserves siblings & snapshots', () => {
  const [r, ops] = [rng(SEED + 1), new Set()];
  for (let c = 0; c < 420; c += 1) {
    const refs = new Map(['2026-12-17', '2026-12-18', '2026-12-19'].map((d) => [d, { wins: '', event: '', nextMethod: '', c1Text: null, c1Title: null }]));
    const state = { docs: new Map(), refs, tpl: DEFAULT_GRID_CELLS };
    for (let s = 0; s < 1 + Math.floor(r() * 14); s += 1) { stepV4(r, state, ops, c * 20 + s); assertV4State(state); }
  }
  assert.equal(ops.size, 6);
  const html = reflectDeepView({ range: periodRange('day', '2026-12-18'), review: { deep: { event: '<script>x</script>' } }, dayTasks: [], dueExperiment: null, tipState: { open: false }, status: null });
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
  const wk = refIsoWeek(due);
  assert.deepEqual({ start: periodRange('week', due).start, end: periodRange('week', due).end }, wk);
  if (!outcome) { assert.equal(periodExperiments([rSrc], wk)[0].outcome, null); return; }
  const rDue = recordFollowup(null, periodRange('day', due), found, { outcome, note: pick(r, TEXTS) }, `${due}T12:00:00Z`);
  const editedSrc = patchReviewSection(rSrc, periodRange('day', src), 'experiment', { ...exp, text: '改写后' }, `${after}T00:00:00Z`);
  assert.equal(dueExperimentFor([editedSrc, rDue], due).followup.actionText, `行动-${src}`);
  assert.equal(periodExperiments([editedSrc, rDue], wk)[0].outcome, outcome);
};

test('V5: seeded calendar, ISO-week & multi-timezone (UTC, Singapore, NY DST) tests match independent reference', () => {
  const [r, outcomes] = [rng(SEED + 2), [null, 'tried', 'not-tried', 'no-chance']];
  for (const d of DATES) for (const o of outcomes) checkDateCase(d, o, r);
  for (const tz of ['UTC', 'Asia/Singapore', 'America/New_York']) {
    for (const stamp of ['2026-03-08T07:30:00Z', '2026-11-01T05:30:00Z', '2026-12-31T23:30:00Z', '2024-02-29T16:30:00Z']) {
      const expected = tzDateOf(tz)(stamp);
      assert.equal(completionDateOf({ id: 'x', status: 'done', doneAt: stamp }, tzDateOf(tz)).date, expected);
    }
  }
  for (let c = 0; c < 420; c += 1) {
    const [y, m] = [2024 + Math.floor(r() * 4), 1 + Math.floor(r() * 12)];
    const d = 1 + Math.floor(r() * new Date(Date.UTC(y, m, 0)).getUTCDate());
    checkDateCase(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, pick(r, outcomes), r);
  }
});
