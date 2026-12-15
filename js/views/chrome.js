// Sidebar lists, footer and loading state.
import { esc } from '../lib/html.js';
import { formatShort } from '../lib/format.js';
import { itemCard } from './card.js';

export const sideLists = ({ overdue, inbox }) => `${overdue.length ? `<section class="side-sec overdue">
  <h2>Overdue <span class="count">${overdue.length}</span></h2>
  <p class="sub">Drag to a time, or defer with a reason.</p>
  ${overdue.map((i) => itemCard(i, { dateLabel: formatShort(i.date) })).join('')}
</section>` : ''}
<section class="side-sec inbox" data-drop="inbox">
  <h2>Inbox <span class="count">${inbox.length}</span></h2>
  <p class="sub">Unscheduled. Drag onto an hour or a day.</p>
  ${inbox.map((i) => itemCard(i)).join('') || '<p class="empty">Nothing waiting. Drop a task here to unschedule it.</p>'}
</section>`;

export const footView = ({ store, readOnly, hasSamples }) => `<p class="store ${esc(store.kind)}">${esc(store.note)}${readOnly ? ' You can view but not change this planner.' : ''}</p>
<div class="foot-actions">
  ${hasSamples ? '<button type="button" class="btn small" data-action="clear-examples" data-confirm>Remove example items</button>' : ''}
  <button type="button" class="btn small" data-action="copy-json">Copy all data as JSON</button>
</div>`;

export const loadingView = (note) => `<div class="loading"><span class="spinner" aria-hidden="true"></span><p>${esc(note)}</p></div>`;
