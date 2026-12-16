// Task card and month chip templates.
import { esc } from '../lib/html.js';
import { isTimedItem, itemStartMin, itemDurationMin, formatMin, formatRangeMin } from '../lib/time.js';

const timeText = (item, range) => {
  const start = itemStartMin(item);
  const dur = itemDurationMin(item);
  return range || dur !== 60 ? formatRangeMin(start, dur) : formatMin(start);
};

const metaFor = (item, { showTime, range, dateLabel }) => {
  const defers = (item.defers ?? []).length;
  const timed = isTimedItem(item);
  const show = timed && (showTime || range || itemDurationMin(item) !== 60 || itemStartMin(item) % 60 !== 0);
  return [
    show ? `<span class="t">${timeText(item, range)}</span>` : '',
    item.seriesId ? '<span class="rep" title="Repeating task">↻</span>' : '',
    dateLabel ? `<span>${esc(dateLabel)}</span>` : '',
    defers ? `<span class="def" title="Deferred ${defers} time${defers > 1 ? 's' : ''}">Deferred ×${defers}</span>` : '',
  ].join('');
};

const resizeHandle = (id, title) => `<span class="resize" data-resize data-nodrag data-id="${id}" title="Drag to change the length" aria-label="Change the length of ${title}"></span>`;

export const itemCard = (item, { showTime = false, range = false, dateLabel = '', compact = false, resize = false, short = false } = {}) => {
  const done = item.status === 'done';
  const id = esc(item.id);
  const title = esc(item.title);
  const meta = metaFor(item, { showTime, range, dateLabel });
  const deferBtn = done || compact
    ? ''
    : `<button class="defer" type="button" data-nodrag data-action="defer" data-id="${id}" aria-label="Defer ${title}">Defer</button>`;
  const dupBtn = compact
    ? ''
    : `<button class="dup" type="button" data-nodrag data-action="duplicate" data-id="${id}" title="Duplicate task" aria-label="Duplicate ${title}">⧉</button>`;
  const acts = dupBtn || deferBtn ? `<span class="card-acts">${dupBtn}${deferBtn}</span>` : '';
  return `<article class="card cat-${esc(item.category)}${done ? ' is-done' : ''}${compact ? ' compact' : ''}${short ? ' short' : ''}" data-item="${id}" tabindex="0">
  <span class="grip" data-grip aria-hidden="true"></span>
  <button class="check" type="button" data-nodrag data-action="toggle" data-id="${id}" aria-pressed="${done}" aria-label="${done ? 'Mark not done' : 'Mark done'}: ${title}"></button>
  <div class="body"><button class="title" type="button" data-action="edit" data-id="${id}">${title}</button>${meta ? `<span class="meta">${meta}</span>` : ''}</div>
  ${acts}${resize ? resizeHandle(id, title) : ''}
</article>`;
};

export const itemChip = (item) => {
  const timed = isTimedItem(item);
  const label = timed ? `<b>${formatMin(itemStartMin(item))}</b> ` : '';
  return `<button type="button" class="chip cat-${esc(item.category)}${item.status === 'done' ? ' is-done' : ''}" data-item="${esc(item.id)}" data-action="edit" data-id="${esc(item.id)}">${label}${esc(item.title)}</button>`;
};

export const cards = (list, opts) => list.map((i) => itemCard(i, opts)).join('');
