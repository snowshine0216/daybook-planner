// Notebook (T11): kind + link shown on each note, edit boxes, filters, and a goal card's linked notes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notebookView } from '../../js/views/notebook.js';
import { noteItem, linkOptions, noteCtx } from '../../js/views/thoughts.js';
import { goalNotes } from '../../js/views/goal-notes.js';

const data = {
  goals: [{ id: 'g1', kind: 'outcome', title: 'Thesis' }],
  pursuits: [{ id: 'p1', goalId: 'g1', title: 'Write <ch1>', status: 'active' }],
  items: [{ id: 'i1', title: 'Draft intro', date: '2026-12-16', pursuitId: 'p1' }],
};
const notes = [
  { id: 'a', kind: 'learning', link: { type: 'goal', id: 'g1' }, text: 'Outlines first #method', date: '2026-12-16', tags: ['method'], createdAt: '2026-12-16T08:00:00Z' },
  { id: 'b', kind: 'question', link: { type: 'pursuit', id: 'p1' }, text: 'How long per chapter?', date: '2026-12-15', tags: [], createdAt: '2026-12-15T08:00:00Z' },
  { id: 'c', text: 'legacy', date: '2026-12-01', tags: [], createdAt: '2026-12-01T08:00:00Z' },
];
const ctx = noteCtx(data);
const view = (f = {}) => notebookView({ notes, filters: { query: '', tag: '', kind: '', link: '', ...f }, editingNote: null, data, ctx });

test('a note shows its kind and what it is linked to (escaped); a legacy note shows Thought and no link', () => {
  const html = noteItem(notes[1], null, ctx);
  assert.match(html, /<span class="kind k-question">Question<\/span>/);
  assert.match(html, /data-note-link="pursuit:p1">Pursuit · Write &lt;ch1&gt;</);
  const legacy = noteItem(notes[2], null, ctx);
  assert.match(legacy, /class="kind k-thought">Thought</);
  assert.doesNotMatch(legacy, /data-note-link/);
});

test('a link to something removed says so instead of vanishing', () => {
  const html = noteItem({ ...notes[0], link: { type: 'goal', id: 'gone' } }, null, ctx);
  assert.match(html, /data-note-link="goal:gone">Goal · \(removed\)</);
});

test('editing a note offers kind and link boxes with its current values selected', () => {
  const html = noteItem(notes[1], 'b', ctx);
  assert.match(html, /<select[^>]*name="kind"[^>]*>[\s\S]*<option value="question" selected>Question<\/option>/);
  assert.match(html, /<select[^>]*name="link"[^>]*>[\s\S]*<option value="pursuit:p1" selected>/);
});

test('linkOptions: "No link" first, grouped choices, escaped labels', () => {
  const html = linkOptions(ctx.targets('2026-12-16'), '');
  assert.match(html, /^<option value="" selected>No link<\/option>/);
  assert.match(html, /<optgroup label="Goals"><option value="goal:g1">Thesis<\/option><\/optgroup>/);
  assert.match(html, /<option value="pursuit:p1">Write &lt;ch1&gt;<\/option>/);
  assert.match(html, /<optgroup label="Tasks"><option value="item:i1">Draft intro/);
});

test('Notebook: counts, kind pills, goal filter and filtered list', () => {
  const all = view();
  assert.match(all, /3 of 3 notes/);
  assert.match(all, /data-action="note-kind" data-kind="learning" aria-pressed="false">Learnings <span>1<\/span>/);
  assert.match(all, /data-kind="thought" aria-pressed="false">Thoughts <span>1<\/span>/, 'a legacy note without kind counts as a thought');
  assert.match(all, /data-kind="" aria-pressed="true">All <span>3<\/span>/);
  assert.match(all, /<select id="notebook-link" data-bind="noteLink"[\s\S]*<option value="goal:g1">Thesis<\/option>/);
  const learn = view({ kind: 'learning' });
  assert.match(learn, /1 of 3 notes/);
  assert.match(learn, /data-kind="learning" aria-pressed="true"/);
  assert.match(view({ link: 'goal:g1' }), /2 of 3 notes/);
  assert.match(view({ link: 'none' }), /1 of 3 notes/);
  assert.match(view({ kind: 'question', link: 'none' }), /No notes match this filter/);
});

test('empty Notebook explains kinds and links', () => {
  const html = notebookView({ notes: [], filters: {}, editingNote: null, data, ctx });
  assert.match(html, /No notes yet/);
});

test('goal card notes: linked notes newest first with kind; nothing when none', () => {
  const html = goalNotes(data.goals[0], notes, data);
  assert.match(html, /<details class="gc-notes"[^>]*><summary>Notes \(2\)<\/summary>/);
  assert.ok(html.indexOf('Outlines first') < html.indexOf('How long per chapter'));
  assert.match(html, /class="kind k-learning">Learning</);
  assert.equal(goalNotes({ id: 'other' }, notes, data), '');
});
