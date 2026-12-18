// Turns user intents into store writes. The store is the only side effect here.
import { newItem, moveItem, toggleDone, deferItem, editItem, placementFor } from '../lib/model.js';
import { setCompletion, clearCompletion as clearItemCompletion } from '../lib/completion.js';
import { itemStartMin, formatDuration } from '../lib/time.js';
import { newNote, editNote } from '../lib/notes.js';
import { newGoal, toggleGoal } from '../lib/goals.js';
import { upsertReview } from '../lib/reviews.js';
import { parseQuickAdd } from '../lib/quickadd.js';
import { exampleData } from '../lib/samples.js';
import { createRecurrenceActions } from './recurrence-actions.js';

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
  // Conditional write: true when it landed, false when the document changed elsewhere (or the write failed, already shown).
  const putIf = (name, doc, ifUpdated) => (guard() ? getStore().putIf(name, doc, ifUpdated).catch((e) => { onWriteError(e); return false; }) : Promise.resolve(false));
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
    if (place.date === item.date && place.startMin === itemStartMin(item)) return;
    putItem(moveItem(item, place, now()), place.date ? 'Moved.' : 'Moved to inbox.');
  };

  const quickAdd = (text, date) => {
    const { title, slot, startMin, hours, durationMin, category } = parseQuickAdd(text);
    if (!title) return;
    put('items', newItem({ title, date, slot, startMin, hours, durationMin, category: category ?? 'work' }, now(), makeId('item')));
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

  const resize = (id, durationMin) => {
    const item = find('items', id);
    if (item) putItem(editItem(item, { durationMin }, now()), `Now ${formatDuration(durationMin)}.`);
  };

  const rec = createRecurrenceActions({ getState, put, remove, toast, makeId, now });

  const toggle = async (id) => {
    const i = find('items', id);
    if (!i) return false;
    const next = toggleDone(i, now());
    const ok = await put('items', next);
    if (!ok) return false;
    if (next.status === 'done') setState({ completionPrompt: { id: next.id, draft: null, error: null, busy: false } });
    else if (getState().completionPrompt?.id === next.id) setState({ completionPrompt: null });
    return true;
  };

  const saveCompletion = async (id, fields) => {
    const i = find('items', id);
    if (!i) return false;
    setState({ completionPrompt: { id, draft: fields, error: null, busy: true } });
    const ok = await put('items', setCompletion(i, fields, now()));
    if (!ok) {
      setState({ completionPrompt: { id, draft: fields, error: '保存失败，已保留内容，请重试。', busy: false } });
      return false;
    }
    setState({ completionPrompt: null });
    toast('Completion summary saved.');
    return true;
  };

  const clearCompletion = async (id) => {
    const i = find('items', id);
    if (!i) return false;
    const ok = await put('items', clearItemCompletion(i, now()));
    if (ok && getState().completionPrompt?.id === id) setState({ completionPrompt: null });
    if (ok) toast('Completion summary cleared.');
    return ok;
  };

  return {
    put,
    putIf,
    remove,
    drop,
    resize,
    quickAdd,
    loadExamples,
    clearExamples,
    duplicateItem: rec.duplicate,
    pasteItem: rec.paste,
    materializeRecurrences: rec.materialize,
    saveTaskWithRepeat: rec.saveWithRepeat,
    deleteTaskWithScope: rec.deleteWithScope,
    toggle,
    saveCompletion,
    clearCompletion,
    skipCompletion: () => setState({ completionPrompt: null }),
    saveItem: (id, patch) => { const i = find('items', id); if (i) put('items', editItem(i, patch, now())); },
    deleteItem: (id) => {
      const i = find('items', id);
      if (!i) return;
      remove('items', id);
      toast(`Deleted “${i.title}”.`, () => put('items', i));
    },
    defer: (id, opts) => { const i = find('items', id); if (i) putItem(deferItem(i, opts, now()), 'Deferred.'); },
    capture: (fields) => { if (fields.text.trim()) put('notes', newNote(fields, now(), makeId('note'))); },
    saveNote: (id, text, meta) => { const n = find('notes', id); if (n && text.trim()) put('notes', editNote(n, text, now(), meta)); },
    deleteNote: (id) => {
      const n = find('notes', id);
      if (!n) return;
      remove('notes', id);
      toast('Note deleted.', () => put('notes', n));
    },
    addGoal: (period, key, title) => { if (title.trim()) put('goals', newGoal({ period, key, title }, now(), makeId('goal'))); },
    toggleGoal: (id) => { const g = find('goals', id); if (g) put('goals', toggleGoal(g, now())); },
    deleteGoal: (id) => remove('goals', id),
    saveReview: (range, patch) => put('reviews', upsertReview(find('reviews', range.id), range, patch, now())),
  };
};
