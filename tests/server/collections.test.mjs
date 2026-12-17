import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCollection, upsert, removeById, docError, snapshotsToPrune, routeData } from '../../server/collections.mjs';

test('only known collections are addressable', () => {
  ['items', 'notes', 'goals', 'reviews', 'pursuits', 'milestones', 'weekTargets', 'roadmaps', 'availability', 'briefs', 'chats', 'settings', 'recurrences']
    .forEach((c) => assert.ok(isCollection(c), c));
  ['../x', 'traces', '', 'items.json', '__proto__'].forEach((c) => assert.equal(isCollection(c), false, c));
});

test('upsert replaces by id and keeps order; remove drops by id; inputs untouched', () => {
  const list = Object.freeze([{ id: 'a', v: 1 }, { id: 'b', v: 1 }]);
  assert.deepEqual(upsert(list, { id: 'a', v: 2 }), [{ id: 'a', v: 2 }, { id: 'b', v: 1 }]);
  assert.deepEqual(upsert(list, { id: 'c', v: 1 }).map((d) => d.id), ['a', 'b', 'c']);
  assert.deepEqual(removeById(list, 'a'), [{ id: 'b', v: 1 }]);
});

test('docError validates shape, id agreement and id charset', () => {
  assert.equal(docError({ id: 'item-1', title: 'x' }, 'item-1'), null);
  assert.match(docError(null, 'a'), /object/);
  assert.match(docError([], 'a'), /object/);
  assert.match(docError({ id: 'b' }, 'a'), /match/);
  assert.match(docError({ id: '../x' }, '../x'), /id/);
  assert.match(docError({ id: 'x'.repeat(201) }, 'x'.repeat(201)), /id/);
});

test('docError rejects malformed item, availability and recurrence payloads at the persistence boundary (C05)', () => {
  assert.equal(docError({ id: 'i1', date: '2026-12-17', startMin: 540, durationMin: 45 }, 'i1', 'items'), null);
  assert.equal(docError({ id: 'i2', date: null, slot: null, hours: 1 }, 'i2', 'items'), null);
  assert.match(docError({ id: 'i1', date: '2026-02-30' }, 'i1', 'items'), /date/);
  assert.match(docError({ id: 'i1', startMin: -10 }, 'i1', 'items'), /startMin/);
  assert.match(docError({ id: 'i1', startMin: 1400, durationMin: 60 }, 'i1', 'items'), /midnight|durationMin/);
  assert.match(docError({ id: 'i1', slot: 25 }, 'i1', 'items'), /slot/);
  assert.match(docError({ id: 'a1', byDay: [] }, 'a1', 'availability'), /byDay/);
  assert.match(docError({ id: 'r1', startDate: 'bad-date' }, 'r1', 'recurrences'), /startDate/);
});

test('snapshots: keep the newest 30 days, prune the rest', () => {
  const days = Array.from({ length: 33 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
  assert.deepEqual(snapshotsToPrune(days, 30), ['2026-11-01', '2026-11-02', '2026-11-03']);
  assert.deepEqual(snapshotsToPrune(['2026-12-01', 'junk'], 30), []);
});

test('routeData parses data API routes and rejects anything else', () => {
  assert.deepEqual(routeData('GET', '/api/data/items'), { op: 'list', name: 'items' });
  assert.deepEqual(routeData('PUT', '/api/data/items/item-1'), { op: 'put', name: 'items', id: 'item-1' });
  assert.deepEqual(routeData('DELETE', '/api/data/notes/n%201'), { op: 'remove', name: 'notes', id: 'n 1' });
  assert.deepEqual(routeData('DELETE', '/api/data/items'), { op: 'clear', name: 'items' });
  assert.equal(routeData('GET', '/api/data/secrets'), null);
  assert.equal(routeData('POST', '/api/data/items'), null);
  assert.equal(routeData('GET', '/api/data/items/a/b'), null);
});
