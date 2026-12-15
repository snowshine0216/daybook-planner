// Journal view: every thought, newest day first, with search and tag filter.
import { esc } from '../lib/html.js';
import { allTags, filterNotes } from '../lib/notes.js';
import { formatLong } from '../lib/format.js';
import { noteList } from './thoughts.js';

const groupByDate = (notes) => {
  const dates = [...new Set(notes.map((n) => n.date))].sort().reverse();
  return dates.map((date) => ({ date, notes: notes.filter((n) => n.date === date) }));
};

const tagBar = (tags, active) => tags.slice(0, 24).map((t) =>
  `<button type="button" class="tagpill" data-action="tag" data-tag="${esc(t.tag)}" aria-pressed="${t.tag === active}">#${esc(t.tag)} <span>${t.count}</span></button>`).join('');

export const journalView = ({ notes, query, tag, editingNote }) => {
  const filtered = filterNotes(notes, { tag, query });
  const groups = groupByDate(filtered);
  const body = groups.length
    ? groups.map((g) => `<section class="jr-day">
  <h2><button type="button" class="link" data-action="open-day" data-date="${esc(g.date)}">${esc(formatLong(g.date))}</button></h2>
  ${noteList(g.notes, editingNote, '')}
</section>`).join('')
    : `<p class="empty big">${notes.length ? 'No thoughts match this filter.' : 'No thoughts yet. Capture one on the left. Use #tags to group them.'}</p>`;
  return `<div class="jr-bar">
  <label class="sr" for="journal-q">Search thoughts</label>
  <input id="journal-q" type="search" data-bind="journalQuery" value="${esc(query)}" placeholder="Search thoughts" autocomplete="off">
  <p class="jr-count">${filtered.length} of ${notes.length} thoughts</p>
  <div class="tags">${tagBar(allTags(notes), tag)}</div>
</div>
${body}`;
};
