import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { docError } from '../../server/collections.mjs';
import { createFsStore } from '../../server/store-fs.mjs';
import { windowMinutesFor } from '../../js/lib/availability.js';
import { expandDates } from '../../js/lib/recurrence.js';

const free = { id: 'availability', byDay: { 1: [['09:00', '11:00']] }, overrides: { '2026-12-15': [[10, 12]] }, ranges: [{ from: '2026-12-14', to: '2026-12-18', byDay: { 1: [[9, 10]] } }] };
const series = { id: 'r1', startDate: '2026-12-14', startMin: 540, durationMin: 30, rule: { cadence: 'days', days: [1, 3], endDate: '2026-12-18' }, exceptions: [] };
const malformed = [
  ['availability', { ...free, byDay: { 1: 'bad' } }],
  ['availability', { ...free, byDay: { 7: [] } }],
  ['availability', { ...free, byDay: { 1: [null] } }],
  ['availability', { ...free, weekday: 'bad' }],
  ['availability', { ...free, overrides: { '2026-12-15': null } }],
  ['availability', { ...free, ranges: [null] }],
  ['availability', { ...free, ranges: [{ from: '2026-12-20', to: '2026-12-14', byDay: {} }] }],
  ['availability', { ...free, ranges: [{ from: '2026-12-14', to: '2026-12-18', byDay: { 1: 'bad' } }] }],
  ['recurrences', { ...series, rule: null }],
  ['recurrences', { ...series, rule: [] }],
  ['recurrences', { ...series, rule: { cadence: 'never' } }],
  ['recurrences', { ...series, rule: { cadence: 'days', days: 'bad' } }],
  ['recurrences', { ...series, rule: { cadence: 'days', days: [7] } }],
  ['recurrences', { ...series, exceptions: 'bad' }],
  ['recurrences', { ...series, durationMin: -1 }],
];

test('nested stored shapes reject every malformed field (D6)', () => {
  for (const [name, doc] of malformed) assert.ok(docError(doc, doc.id, name), JSON.stringify(doc));
});

test('valid stored templates and series remain readable (D6)', () => {
  assert.equal(docError(free, free.id, 'availability'), null);
  assert.equal(docError(series, series.id, 'recurrences'), null);
  assert.deepEqual(windowMinutesFor({ availability: free }, '2026-12-14'), [[540, 600]]);
  assert.deepEqual(expandDates(series, '2026-12-14', '2026-12-18'), ['2026-12-14', '2026-12-16']);
});

test('direct store writes reject malformed documents before persistence (D6)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'daybook-shapes-'));
  try {
    const store = createFsStore({ dir, today: () => '2026-12-17' });
    await store.put('availability', free); await store.put('recurrences', series);
    const before = await Promise.all(['availability', 'recurrences'].map((c) => readFile(join(dir, `${c}.json`), 'utf8')));
    for (const [name, doc] of malformed) await assert.rejects(store.put(name, doc), /invalid document/);
    const after = await Promise.all(['availability', 'recurrences'].map((c) => readFile(join(dir, `${c}.json`), 'utf8')));
    assert.deepEqual(after, before);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
