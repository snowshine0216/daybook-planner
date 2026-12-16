// Task duplicate, copy/paste and recurrence actions (V2-4).
import { addDays } from '../lib/dates.js';
import { editItem } from '../lib/model.js';
import {
  duplicateItem, newSeries, materializeMissing,
  deleteOneOccurrence, deleteFutureOccurrences, editFutureOccurrences,
} from '../lib/recurrence.js';

const HORIZON_DAYS = 60;
const horizonEnd = (today, extra) => { const b = addDays(today, HORIZON_DAYS); return extra && extra > b ? extra : b; };
const findItem = (deps, id) => deps.getState().items.find((i) => i.id === id);
const findSeries = (deps, id) => (deps.getState().recurrences ?? []).find((r) => r.id === id);

const createRepeating = async (deps, item, patch, repeat) => {
  const updated = editItem(item, patch, deps.now());
  const series = newSeries({ ...updated, startDate: updated.date, rule: repeat }, deps.now(), deps.makeId('rec'));
  const first = { ...updated, seriesId: series.id, occurrenceDate: updated.date };
  const s = deps.getState();
  const rest = materializeMissing([series], [...s.items.filter((i) => i.id !== first.id), first], updated.date, horizonEnd(s.today), deps.now(), deps.makeId);
  await deps.put('recurrences', series);
  await deps.put('items', first);
  await Promise.all(rest.map((i) => deps.put('items', i)));
  deps.toast(`Repeating task saved (${rest.length + 1} occurrences).`);
};

const editFuture = async (deps, series, item, patch, repeat) => {
  const s = deps.getState();
  if (repeat.cadence === 'none') {
    const fut = deleteFutureOccurrences(series, item, s.items, deps.now());
    const detached = { ...editItem(item, patch, deps.now()), seriesId: undefined, occurrenceDate: undefined };
    await (fut.removeSeries ? deps.remove('recurrences', fut.removeSeries) : deps.put('recurrences', fut.series));
    await Promise.all(fut.removeIds.filter((id) => id !== item.id).map((id) => deps.remove('items', id)));
    await deps.put('items', detached);
    deps.toast('Stopped repeating from this occurrence.');
    return;
  }
  const next = editFutureOccurrences(series, item, { ...patch, rule: repeat }, s.items, horizonEnd(s.today), deps.now(), deps.makeId);
  await Promise.all(next.putSeries.map((r) => deps.put('recurrences', r)));
  await Promise.all(next.removeIds.map((id) => deps.remove('items', id)));
  await Promise.all(next.createItems.map((i) => deps.put('items', i)));
  deps.toast('Updated this and future occurrences.');
};

const duplicate = (deps) => async (id, place = {}) => {
  const src = findItem(deps, id);
  if (!src) return null;
  const copy = duplicateItem(src, place, deps.now(), deps.makeId('item'));
  if (await deps.put('items', copy)) deps.toast(`Duplicated “${copy.title}”.`, () => deps.remove('items', copy.id));
  return copy;
};

const paste = (deps) => async (snapshot, place = {}) => {
  if (!snapshot) return null;
  const copy = duplicateItem(snapshot, place, deps.now(), deps.makeId('item'));
  if (await deps.put('items', copy)) deps.toast(`Pasted “${copy.title}”.`, () => deps.remove('items', copy.id));
  return copy;
};

const materialize = (deps) => async (until = null) => {
  const s = deps.getState();
  const list = s.recurrences ?? [];
  if (!list.length) return 0;
  const missing = materializeMissing(list, s.items, s.today, horizonEnd(s.today, until), deps.now(), deps.makeId);
  if (missing.length) await Promise.all(missing.map((i) => deps.put('items', i)));
  return missing.length;
};

const saveWithRepeat = (deps) => async (id, patch, repeat = { cadence: 'none' }, scope = 'one') => {
  const item = findItem(deps, id);
  if (!item) return;
  const series = item.seriesId ? findSeries(deps, item.seriesId) : null;
  if (series && scope === 'future') return editFuture(deps, series, item, patch, repeat);
  if (!series && repeat.cadence !== 'none' && patch.date) return createRepeating(deps, item, patch, repeat);
  await deps.put('items', editItem(item, patch, deps.now()));
};

const deleteFuture = async (deps, series, item) => {
  const fut = deleteFutureOccurrences(series, item, deps.getState().items, deps.now());
  await (fut.removeSeries ? deps.remove('recurrences', fut.removeSeries) : deps.put('recurrences', fut.series));
  await Promise.all(fut.removeIds.map((rid) => deps.remove('items', rid)));
  deps.toast(`Deleted ${fut.removeIds.length} occurrence${fut.removeIds.length === 1 ? '' : 's'}.`);
};

const deleteWithScope = (deps) => async (id, scope = 'one') => {
  const item = findItem(deps, id);
  if (!item) return;
  const series = item.seriesId ? findSeries(deps, item.seriesId) : null;
  if (!series) { await deps.remove('items', id); deps.toast(`Deleted “${item.title}”.`, () => deps.put('items', item)); return; }
  if (scope === 'future') return deleteFuture(deps, series, item);
  const one = deleteOneOccurrence(series, item, deps.now());
  await deps.put('recurrences', one.series);
  await deps.remove('items', one.removeId);
  deps.toast(`Deleted “${item.title}”.`, async () => { await deps.put('recurrences', series); await deps.put('items', item); });
};

export const createRecurrenceActions = (deps) => ({
  duplicate: duplicate(deps),
  paste: paste(deps),
  materialize: materialize(deps),
  saveWithRepeat: saveWithRepeat(deps),
  deleteWithScope: deleteWithScope(deps),
});
