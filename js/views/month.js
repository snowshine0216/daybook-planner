// Month view: calendar grid of droppable days under the month's goals.
import { monthGrid, monthKey } from '../lib/dates.js';
import { itemsOn } from '../lib/model.js';
import { formatLong } from '../lib/format.js';
import { esc } from '../lib/html.js';
import { itemChip } from './card.js';
import { goalsStrip } from './goals.js';

const HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_CHIPS = 3;

const dots = (list) => list.slice(0, 8)
  .map((i) => `<span class="dot cat-${esc(i.category)}${i.status === 'done' ? ' done' : ''}"></span>`).join('');

const cell = (d, key, items, today) => {
  const list = itemsOn(items, d);
  const cls = [monthKey(d) !== monthKey(key) ? 'out' : '', d === today ? 'today' : '', d < today ? 'past' : ''].filter(Boolean).join(' ');
  const more = list.length > MAX_CHIPS ? `<span class="more">+${list.length - MAX_CHIPS} more</span>` : '';
  return `<div class="mcell ${cls}" data-drop="day" data-date="${d}">
  <button type="button" class="mnum" data-action="open-day" data-date="${d}" aria-label="Open ${formatLong(d)}">${Number(d.slice(8))}</button>
  <div class="mitems">${list.slice(0, MAX_CHIPS).map(itemChip).join('')}${more}</div>
  <div class="mdots">${dots(list)}</div>
</div>`;
};

export const monthView = ({ key, items, goals, today }) => `${goalsStrip('month', key, goals)}
<div class="month" role="grid" aria-label="Month calendar">
  ${HEAD.map((h) => `<div class="mhead">${h}</div>`).join('')}
  ${monthGrid(key).map((d) => cell(d, key, items, today)).join('')}
</div>`;
