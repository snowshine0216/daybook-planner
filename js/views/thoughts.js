// Thought (note) templates, shared by Day and Journal.
import { esc } from '../lib/html.js';
import { MOODS } from '../lib/notes.js';
import { formatTime } from '../lib/format.js';

// Tags are [\p{L}\p{N}_-], so they are safe once the text is escaped.
const linkTags = (safe) => safe.replace(/#([\p{L}\p{N}_-]+)/gu,
  (_, t) => `<button type="button" class="tag" data-action="tag" data-tag="${t.toLowerCase()}">#${t}</button>`);

const editForm = (n) => `<form class="note-edit" data-form="note-edit" data-id="${esc(n.id)}">
  <label class="sr" for="note-edit-${esc(n.id)}">Edit thought</label>
  <textarea id="note-edit-${esc(n.id)}" name="text" rows="4" data-keep>${esc(n.text)}</textarea>
  <div class="row"><button class="btn small primary" type="submit">Save</button><button class="btn small" type="button" data-action="note-cancel">Cancel</button></div>
</form>`;

export const noteItem = (n, editingId) => `<article class="note">
  <header>
    <time>${esc(formatTime(n.createdAt))}</time>
    ${n.mood ? `<span class="mood m${esc(n.mood)}">${esc(MOODS[n.mood - 1] ?? '')}</span>` : ''}
    <span class="spacer"></span>
    <button type="button" class="link" data-action="note-edit" data-id="${esc(n.id)}">Edit</button>
    <button type="button" class="link danger" data-action="note-del" data-id="${esc(n.id)}" data-confirm>Delete</button>
  </header>
  ${editingId === n.id ? editForm(n) : `<p>${linkTags(esc(n.text))}</p>`}
</article>`;

export const noteList = (notes, editingId, empty) =>
  (notes.length ? notes.map((n) => noteItem(n, editingId)).join('') : `<p class="empty">${esc(empty)}</p>`);
