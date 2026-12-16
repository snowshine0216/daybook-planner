// Note templates shared by Day, Notebook and Review: kind, link (T11), mood, tags, inline edit.
import { esc } from '../lib/html.js';
import { MOODS } from '../lib/notes.js';
import { KINDS, kindOf, linkValue, linkLabels, linkTargets } from '../lib/notebook.js';
import { formatTime } from '../lib/format.js';

const KIND_NAME = { thought: 'Thought', learning: 'Learning', question: 'Question' };
const TYPE_NAME = { goal: 'Goal', pursuit: 'Pursuit', item: 'Task' };
const EMPTY = { goals: [], pursuits: [], items: [] };

// Labels for every link plus the link choices for a note's day; built once per render.
export const noteCtx = (data = EMPTY) => ({
  labels: linkLabels(data),
  targets: (date, current = null) => linkTargets(data, date, current),
});
const NO_CTX = noteCtx();

export const kindBadge = (n) => `<span class="kind k-${kindOf(n)}">${KIND_NAME[kindOf(n)]}</span>`;

const opt = (value, label, selected) => `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;
export const kindOptions = (selected) => KINDS.map((k) => opt(k, KIND_NAME[k], selected)).join('');
export const linkOptions = (groups, selected) => opt('', 'No link', selected) + groups.map((g) =>
  `<optgroup label="${esc(g.group)}">${g.options.map((o) => opt(o.value, o.label, selected)).join('')}</optgroup>`).join('');

const linkChip = (n, labels) => {
  const v = linkValue(n.link);
  if (!v) return '';
  const label = labels[v] ?? `${TYPE_NAME[n.link.type]} · (removed)`;
  return `<span class="note-link" data-note-link="${esc(v)}">${esc(label)}</span>`;
};

// Tags are [\p{L}\p{N}_-], so they are safe once the text is escaped.
const linkTags = (safe) => safe.replace(/#([\p{L}\p{N}_-]+)/gu,
  (_, t) => `<button type="button" class="tag" data-action="tag" data-tag="${t.toLowerCase()}">#${t}</button>`);

const editForm = (n, ctx) => `<form class="note-edit" data-form="note-edit" data-id="${esc(n.id)}">
  <label class="sr" for="note-edit-${esc(n.id)}">Edit note</label>
  <textarea id="note-edit-${esc(n.id)}" name="text" rows="4" data-keep>${esc(n.text)}</textarea>
  <div class="row"><label class="sr" for="note-kind-${esc(n.id)}">Kind</label><select id="note-kind-${esc(n.id)}" name="kind" data-keep>${kindOptions(kindOf(n))}</select>
  <label class="sr" for="note-link-${esc(n.id)}">Linked to</label><select id="note-link-${esc(n.id)}" name="link" data-keep>${linkOptions(ctx.targets(n.date, n.link), linkValue(n.link))}</select></div>
  <div class="row"><button class="btn small primary" type="submit">Save</button><button class="btn small" type="button" data-action="note-cancel">Cancel</button></div>
</form>`;

export const noteItem = (n, editingId, ctx = NO_CTX) => `<article class="note" data-note-id="${esc(n.id)}" data-kind="${kindOf(n)}">
  <header>
    <time>${esc(formatTime(n.createdAt))}</time>
    ${kindBadge(n)}
    ${n.mood ? `<span class="mood m${esc(n.mood)}">${esc(MOODS[n.mood - 1] ?? '')}</span>` : ''}
    ${linkChip(n, ctx.labels)}
    <span class="spacer"></span>
    <button type="button" class="link" data-action="note-edit" data-id="${esc(n.id)}">Edit</button>
    <button type="button" class="link danger" data-action="note-del" data-id="${esc(n.id)}" data-confirm>Delete</button>
  </header>
  ${editingId === n.id ? editForm(n, ctx) : `<p>${linkTags(esc(n.text))}</p>`}
</article>`;

export const noteList = (notes, editingId, empty, ctx = NO_CTX) =>
  (notes.length ? notes.map((n) => noteItem(n, editingId, ctx)).join('') : `<p class="empty">${esc(empty)}</p>`);
