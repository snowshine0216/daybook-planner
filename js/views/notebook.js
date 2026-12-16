// Notebook view (T11, replaces Journal): every note newest day first; filters by kind, goal / unlinked, tag and text.
import { esc } from '../lib/html.js';
import { allTags } from '../lib/notes.js';
import { filterNotebook, goalFilters, kindOf } from '../lib/notebook.js';
import { formatLong } from '../lib/format.js';
import { noteList } from './thoughts.js';

const groupByDate = (notes) => {
  const dates = [...new Set(notes.map((n) => n.date))].sort().reverse();
  return dates.map((date) => ({ date, notes: notes.filter((n) => n.date === date) }));
};

const tagBar = (tags, active) => tags.slice(0, 24).map((t) =>
  `<button type="button" class="tagpill" data-action="tag" data-tag="${esc(t.tag)}" aria-pressed="${t.tag === active}">#${esc(t.tag)} <span>${t.count}</span></button>`).join('');

const KIND_PILLS = [['', 'All'], ['thought', 'Thoughts'], ['learning', 'Learnings'], ['question', 'Questions']];
const kindCount = (notes, k) => (k ? notes.filter((n) => kindOf(n) === k).length : notes.length);
const kindBar = (notes, active) => `<div class="kinds" role="group" aria-label="Kind">${KIND_PILLS.map(([k, label]) =>
  `<button type="button" class="tagpill" data-action="note-kind" data-kind="${k}" aria-pressed="${k === active}">${label} <span>${kindCount(notes, k)}</span></button>`).join('')}</div>`;

const linkSelect = (goals, active) => {
  const opts = [['', 'Any link'], ['none', 'Not linked'], ...goals.map((g) => [g.value, g.label])];
  return `<label class="sr" for="notebook-link">Linked to</label><select id="notebook-link" data-bind="noteLink">${opts.map(([v, label]) =>
    `<option value="${esc(v)}"${v === active ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
};

const EMPTY_TEXT = 'No notes yet. Capture one on the left: a thought, a learning or a question, linked to a goal, pursuit or task if you like. Use #tags to group them.';

export const notebookView = ({ notes, filters = {}, editingNote, data, ctx }) => {
  const filtered = filterNotebook(notes, filters, data);
  const body = groupByDate(filtered).map((g) => `<section class="jr-day">
  <h2><button type="button" class="link" data-action="open-day" data-date="${esc(g.date)}">${esc(formatLong(g.date))}</button></h2>
  ${noteList(g.notes, editingNote, '', ctx)}
</section>`).join('') || `<p class="empty big">${notes.length ? 'No notes match this filter.' : esc(EMPTY_TEXT)}</p>`;
  return `<div class="jr-bar">
  <div class="row"><label class="sr" for="notebook-q">Search notes</label>
  <input id="notebook-q" type="search" data-bind="noteQuery" value="${esc(filters.query ?? '')}" placeholder="Search notes" autocomplete="off">
  ${linkSelect(goalFilters(data.goals), filters.link ?? '')}</div>
  ${kindBar(notes, filters.kind ?? '')}
  <p class="jr-count">${filtered.length} of ${notes.length} notes</p>
  <div class="tags">${tagBar(allTags(notes), filters.tag ?? '')}</div>
</div>
${body}`;
};
