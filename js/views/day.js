// Day view: an hour grid where tasks span their length, plus the day's thoughts.
import { itemsOn, slotsFor, itemHours } from '../lib/model.js';
import { layoutDay, gridColumns } from '../lib/timeline.js';
import { notesOn } from '../lib/notes.js';
import { hourLabel } from '../lib/dates.js';
import { itemCard, cards } from './card.js';
import { noteList } from './thoughts.js';

const hourClass = (h, isToday, nowHour) => {
  if (!isToday) return '';
  if (h === nowHour) return ' now';
  return h < nowHour ? ' past' : '';
};

// Row r of the grid is hour hours[r - 1]; the zones behind the cards take the drops.
const hourRow = (key, h, row, cls) => `<div class="hour${cls}" style="grid-row:${row}">${hourLabel(h)}</div>
<div class="zone${cls}" data-drop="slot" data-date="${key}" data-slot="${h}" style="grid-row:${row}"></div>`;

const placed = (p, firstHour, cols) => {
  const width = cols / p.lanes;
  return `<div class="tl-item" data-start="${p.start}" style="grid-row:${p.start - firstHour + 1} / span ${p.end - p.start};grid-column:${2 + p.lane * width} / span ${width}">
  ${itemCard(p.item, { range: itemHours(p.item) > 1, resize: true })}
</div>`;
};

const timeline = (key, list, isToday, nowHour) => {
  const hours = slotsFor(list);
  const layout = layoutDay(list);
  const cols = gridColumns(layout);
  return `<div class="timeline" style="grid-template-columns:var(--hour-col) repeat(${cols}, minmax(0, 1fr))">
  ${hours.map((h, i) => hourRow(key, h, i + 1, hourClass(h, isToday, nowHour))).join('')}
  ${layout.map((p) => placed(p, hours[0], cols)).join('')}
</div>`;
};

export const emptyCallout = () => `<section class="callout">
  <div><h2>Your planner is empty</h2><p>Add a task on the left, or load an example week to try dragging, deferring and reviewing.</p></div>
  <button class="btn accent" type="button" data-action="load-examples">Load example week</button>
</section>`;

const daySummary = (list) => {
  const done = list.filter((i) => i.status === 'done').length;
  return list.length ? `<p class="day-sum"><b>${done}</b> of ${list.length} done</p>` : '<p class="day-sum">Nothing planned yet</p>';
};

export const dayView = ({ key, items, notes, today, nowHour, isEmpty, editingNote, ctx }) => {
  const list = itemsOn(items, key);
  const anytime = list.filter((i) => !Number.isInteger(i.slot));
  return `${isEmpty ? emptyCallout() : ''}
<div class="day-grid">
  <section class="schedule" aria-label="Schedule">
    <div class="sched-head">${daySummary(list)}</div>
    <div class="slot anytime" data-drop="slot" data-date="${key}" data-slot="">
      <div class="hour any">Any time</div><div class="slot-items">${cards(anytime)}</div>
    </div>
    ${timeline(key, list, key === today, nowHour)}
  </section>
  <section class="thoughts" aria-label="Thoughts">
    <h2>Thoughts</h2>
    ${noteList(notesOn(notes, key), editingNote, 'No notes for this day yet. Capture one on the left.', ctx)}
  </section>
</div>`;
};
