// Turns user intents into store writes. The store is the only side effect here.
import { newItem, moveItem, toggleDone, deferItem, editItem, placementFor } from '../lib/model.js';
import { newNote, editNote } from '../lib/notes.js';
import { newGoal, toggleGoal } from '../lib/goals.js';
import { upsertReview } from '../lib/reviews.js';
import { parseQuickAdd } from '../lib/quickadd.js';
import { exampleData } from '../lib/samples.js';

export const createActions = ({ getState, setState, getStore, toast, makeId, now }) => {
  const find = (name, id) => getState()[name].find((d) => d.id === id);

  const onWriteError = (e) => {
    if (e?.code === 'invalid_argument') { setState({ readOnly: true }); toast('This planner is read-only for you.'); return; }
    if (e?.code === 'quota_exceeded') { toast('Storage is full. Remove old items before adding more.'); return; }
    toast('Could not save. Check your connection and try again.');
  };
  const guard = () => {
    if (!getStore()) { toast('Still opening your planner. Try again in a moment.'); return false; }
    if (getState().readOnly) { toast('This planner is read-only for you.'); return false; }
    return true;
  };
  // Resolve to true when written, false when not (the reason is already shown), so callers never claim success.
  const settle = (p) => p.then(() => true, (e) => { onWriteError(e); return false; });
  const put = (name, doc) => (guard() ? settle(getStore().put(name, doc)) : Promise.resolve(false));
  const remove = (name, id) => (guard() ? settle(getStore().remove(name, id)) : Promise.resolve(false));
  const putItem = (next, message) => {
    const prev = find('items', next.id);
    put('items', next);
    if (message && prev) toast(message, () => put('items', prev));
  };

  const drop = (id, zone) => {
    const item = find('items', id);
    if (!item) return;
    const place = placementFor(item, zone);
    if (place.date === item.date && place.slot === item.slot) return;
    putItem(moveItem(item, place, now()), place.date ? 'Moved.' : 'Moved to inbox.');
  };

  const quickAdd = (text, date) => {
    const { title, slot, hours, category } = parseQuickAdd(text);
    if (!title) return;
    put('items', newItem({ title, date, slot, hours, category: category ?? 'work' }, now(), makeId('item')));
  };

  const loadExamples = async () => {
    const { items, notes } = exampleData(getState().today, now(), makeId);
    for (const i of items) await put('items', i);
    for (const n of notes) await put('notes', n);
    toast('Example week loaded. Remove it any time from the footer.');
  };

  const clearExamples = async () => {
    const { items, notes } = getState();
    for (const i of items.filter((x) => x.sample)) await remove('items', i.id);
    for (const n of notes.filter((x) => x.sample)) await remove('notes', n.id);
    toast('Example items removed.');
  };

  const resize = (id, hours) => {
    const item = find('items', id);
    if (item) putItem(editItem(item, { hours }, now()), `Now ${hours} hour${hours > 1 ? 's' : ''}.`);
  };

  return {
    put,
    remove,
    drop,
    resize,
    quickAdd,
    loadExamples,
    clearExamples,
    toggle: (id) => { const i = find('items', id); if (i) put('items', toggleDone(i, now())); },
    saveItem: (id, patch) => { const i = find('items', id); if (i) put('items', editItem(i, patch, now())); },
    deleteItem: (id) => {
      const i = find('items', id);
      if (!i) return;
      remove('items', id);
      toast(`Deleted “${i.title}”.`, () => put('items', i));
    },
    defer: (id, opts) => { const i = find('items', id); if (i) putItem(deferItem(i, opts, now()), 'Deferred.'); },
    capture: (text, date, mood) => { if (text.trim()) put('notes', newNote({ text, date, mood }, now(), makeId('note'))); },
    saveNote: (id, text) => { const n = find('notes', id); if (n && text.trim()) put('notes', editNote(n, text, now())); },
    deleteNote: (id) => {
      const n = find('notes', id);
      if (!n) return;
      remove('notes', id);
      toast('Thought deleted.', () => put('notes', n));
    },
    addGoal: (period, key, title) => { if (title.trim()) put('goals', newGoal({ period, key, title }, now(), makeId('goal'))); },
    toggleGoal: (id) => { const g = find('goals', id); if (g) put('goals', toggleGoal(g, now())); },
    deleteGoal: (id) => remove('goals', id),
    saveReview: (range, patch) => put('reviews', upsertReview(find('reviews', range.id), range, patch, now())),
  };
};
