// Task card and month chip templates.
import { esc } from '../lib/html.js';
import { timeLabel } from '../lib/dates.js';
import { itemHours } from '../lib/model.js';

const metaFor = (item, { showTime, range, dateLabel }) => {
  const defers = (item.defers ?? []).length;
  const timed = Number.isInteger(item.slot);
  return [
    (showTime || range) && timed ? `<span class="t">${timeLabel(item.slot, itemHours(item))}</span>` : '',
    dateLabel ? `<span>${esc(dateLabel)}</span>` : '',
    defers ? `<span class="def" title="Deferred ${defers} time${defers > 1 ? 's' : ''}">Deferred ×${defers}</span>` : '',
  ].join('');
};

const resizeHandle = (id, title) => `<span class="resize" data-resize data-nodrag data-id="${id}" title="Drag to change the length" aria-label="Change the length of ${title}"></span>`;

export const itemCard = (item, { showTime = false, range = false, dateLabel = '', compact = false, resize = false } = {}) => {
  const done = item.status === 'done';
  const id = esc(item.id);
  const title = esc(item.title);
  const meta = metaFor(item, { showTime, range, dateLabel });
  const deferBtn = done || compact
    ? ''
    : `<button class="defer" type="button" data-nodrag data-action="defer" data-id="${id}" aria-label="Defer ${title}">Defer</button>`;
  return `<article class="card cat-${esc(item.category)}${done ? ' is-done' : ''}${compact ? ' compact' : ''}" data-item="${id}">
  <span class="grip" data-grip aria-hidden="true"></span>
  <button class="check" type="button" data-nodrag data-action="toggle" data-id="${id}" aria-pressed="${done}" aria-label="${done ? 'Mark not done' : 'Mark done'}: ${title}"></button>
  <div class="body"><button class="title" type="button" data-action="edit" data-id="${id}">${title}</button>${meta ? `<span class="meta">${meta}</span>` : ''}</div>
  ${deferBtn}${resize ? resizeHandle(id, title) : ''}
</article>`;
};

export const itemChip = (item) => `<button type="button" class="chip cat-${esc(item.category)}${item.status === 'done' ? ' is-done' : ''}" data-item="${esc(item.id)}" data-action="edit" data-id="${esc(item.id)}">${Number.isInteger(item.slot) ? `<b>${item.slot}</b> ` : ''}${esc(item.title)}</button>`;

export const cards = (list, opts) => list.map((i) => itemCard(i, opts)).join('');
