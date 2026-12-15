// Week focus / month goals strip.
import { esc } from '../lib/html.js';
import { goalKey, goalsFor } from '../lib/goals.js';

const goalRow = (g) => `<li class="goal${g.done ? ' is-done' : ''}">
  <button type="button" class="check small" data-action="goal-toggle" data-id="${esc(g.id)}" aria-pressed="${g.done}" aria-label="${g.done ? 'Mark not done' : 'Mark done'}: ${esc(g.title)}"></button>
  <span class="gt">${esc(g.title)}</span>
  <button type="button" class="link danger" data-action="goal-del" data-id="${esc(g.id)}" data-confirm aria-label="Remove goal ${esc(g.title)}">Remove</button>
</li>`;

export const goalsStrip = (period, dateKey, goals) => {
  const list = goalsFor(goals, period, dateKey);
  const key = goalKey(period, dateKey);
  const title = period === 'week' ? 'Week focus' : 'Month goals';
  const inputId = `goal-${period}-${key}`;
  return `<section class="goals" aria-label="${title}">
  <h2>${title}</h2>
  <ul>${list.map(goalRow).join('')}</ul>
  <form class="goal-add" data-form="goal" data-period="${period}" data-key="${esc(key)}">
    <label class="sr" for="${esc(inputId)}">Add a ${period} goal</label>
    <input id="${esc(inputId)}" name="title" data-keep maxlength="140" placeholder="${list.length ? 'Add another' : `What matters most this ${period}?`}" autocomplete="off">
    <button class="btn small" type="submit">Add</button>
  </form>
</section>`;
};
