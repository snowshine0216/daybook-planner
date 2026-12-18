// Day view: a 15-min grid where tasks span their minute length, plus the day's thoughts.
import { itemsOn, slotsFor, DAY_HOURS } from '../lib/model.js';
import { isTimedItem } from '../lib/time.js';
import { layoutDay, gridColumns } from '../lib/timeline.js';
import { notesOn } from '../lib/notes.js';
import { hourLabel } from '../lib/dates.js';
import { esc } from '../lib/html.js';
import { itemCard, cards } from './card.js';
import { noteList } from './thoughts.js';

const QUARTERS = [0, 15, 30, 45];

const hourClass = (h, isToday, nowHour) => {
  if (!isToday) return '';
  if (h === nowHour) return ' now';
  return h < nowHour ? ' past' : '';
};

const quarterZone = (key, h, q, row, cls) => {
  const slotAttr = q === 0 ? ` data-slot="${h}"` : '';
  const qCls = q === 0 ? '' : q === 30 ? ' q-half' : ' q-sub';
  return `<div class="zone${cls}${qCls}" data-drop="slot" data-date="${key}"${slotAttr} data-min="${h * 60 + q}" style="grid-row:${row}"></div>`;
};

const hourRow = (key, h, idx, cls) => {
  const base = idx * 4 + 1;
  return `<div class="hour${cls}" style="grid-row:${base} / span 4">${hourLabel(h)}</div>`
    + QUARTERS.map((q, i) => quarterZone(key, h, q, base + i, cls)).join('');
};

const placed = (p, firstMin, cols) => {
  const width = cols / p.lanes;
  const rowStart = Math.floor((p.start - firstMin) / 15) + 1;
  const rowSpan = Math.max(1, Math.ceil((p.end - firstMin) / 15) - rowStart + 1);
  const dur = p.end - p.start;
  return `<div class="tl-item${dur < 45 ? ' short' : ''}" data-start="${Math.floor(p.start / 60)}" data-start-min="${p.start}" data-dur-min="${dur}" style="grid-row:${rowStart} / span ${rowSpan};grid-column:${2 + p.lane * width} / span ${width}">
  ${itemCard(p.item, { range: dur !== 60 || p.start % 60 !== 0, resize: true, short: dur < 45 })}
</div>`;
};

const timeline = (key, list, isToday, nowHour, displayHours = DAY_HOURS) => {
  const hours = slotsFor(list, displayHours);
  const layout = layoutDay(list);
  const cols = gridColumns(layout);
  return `<div class="timeline" style="grid-template-columns:var(--hour-col) repeat(${cols}, minmax(0, 1fr))">
  ${hours.map((h, i) => hourRow(key, h, i, hourClass(h, isToday, nowHour))).join('')}
  ${layout.map((p) => placed(p, hours[0] * 60, cols)).join('')}
</div>`;
};

export const emptyCallout = () => `<section class="callout">
  <div><h2>Your planner is empty</h2><p>Add a task on the left, or load an example week to try dragging, deferring and reviewing.</p></div>
  <button class="btn accent" type="button" data-action="load-examples">Load example week</button>
</section>`;

const daySummary = (list, key) => {
  const done = list.filter((i) => i.status === 'done').length;
  const text = list.length ? `<p class="day-sum"><b>${done}</b> of ${list.length} done</p>` : '<p class="day-sum">Nothing planned yet</p>';
  return `${text}<button type="button" class="btn small" data-action="open-reflect" data-date="${key}">Reflect · 反思</button>`;
};

const practiceCue = (due, key) => (due ? `<aside class="practice-cue" aria-label="Yesterday experiment cue">
  <span><b>今日试一次：</b>${esc(due.text)}${due.followup ? '（已记录）' : ''}</span>
  <button type="button" class="link small" data-action="open-reflect" data-date="${key}">${due.followup ? '查看反思' : '去记录结果'}</button>
</aside>` : '');

export const dayView = ({ key, items, notes, today, nowHour, isEmpty, editingNote, ctx, displayHours, dueExperiment }) => {
  const list = itemsOn(items, key);
  const anytime = list.filter((i) => !isTimedItem(i));
  return `${isEmpty ? emptyCallout() : ''}${key === today ? practiceCue(dueExperiment, key) : ''}
<div class="day-grid">
  <section class="schedule" aria-label="Schedule">
    <div class="sched-head">${daySummary(list, key)}</div>
    <div class="slot anytime" data-drop="slot" data-date="${key}" data-slot="" data-min="">
      <div class="hour any">Any time</div><div class="slot-items">${cards(anytime)}</div>
    </div>
    ${timeline(key, list, key === today, nowHour, displayHours)}
  </section>
  <section class="thoughts" aria-label="Notes">
    <h2>Notes</h2>
    ${noteList(notesOn(notes, key), editingNote, 'No notes for this day yet. Capture one on the left.', ctx)}
  </section>
</div>`;
};
