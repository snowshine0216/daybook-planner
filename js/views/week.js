// Week view: seven droppable day columns under the week's focus.
import { weekKeys } from '../lib/dates.js';
import { itemsOn } from '../lib/model.js';
import { formatDayName, formatLong } from '../lib/format.js';
import { cards } from './card.js';
import { goalsStrip } from './goals.js';

const column = (key, items, today) => {
  const list = itemsOn(items, key);
  const done = list.filter((i) => i.status === 'done').length;
  return `<section class="wcol${key === today ? ' today' : ''}${key < today ? ' past' : ''}" data-drop="day" data-date="${key}">
  <header>
    <button type="button" class="wday" data-action="open-day" data-date="${key}" aria-label="Open ${formatLong(key)}">
      <span class="dn">${formatDayName(key)}</span><span class="dd">${Number(key.slice(8))}</span>
    </button>
    ${list.length ? `<span class="cnt">${done}/${list.length}</span>` : ''}
  </header>
  <div class="wcol-items">${cards(list, { showTime: true, compact: true }) || '<p class="drop-hint">Drop tasks here</p>'}</div>
</section>`;
};

export const weekView = ({ key, items, goals, today }) => `${goalsStrip('week', key, goals)}
<div class="week">${weekKeys(key).map((d) => column(d, items, today)).join('')}</div>`;
