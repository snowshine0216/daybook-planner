// Keyboard for the proposed-week grid (T6 grade S5). A focused block: arrows move it by an hour or a day, − / + change its
// length, Delete removes it. A focused cell (Add / Free modes): arrows move focus, Enter or Space acts like a click.
// The grid is re-rendered after each edit, so focus is put back on the same block or cell.
const MOVES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

const refocus = (selector) => requestAnimationFrame(() => document.querySelector(selector)?.focus());

const onBlock = (week, el, e) => {
  const i = Number(el.dataset.i);
  const move = el.closest('.mode-move');
  if (MOVES[e.key] && move) week.shift(i, ...MOVES[e.key]);
  else if ((e.key === '-' || e.key === '_') && move) week.nudge(i, -1);
  else if ((e.key === '+' || e.key === '=') && move) week.nudge(i, 1);
  else if (e.key === 'Delete' || e.key === 'Backspace') { week.remove(i); refocus(`.wp-block[data-i="${i}"], .wp-block[data-i="${i - 1}"]`); return true; }
  else return false;
  refocus(`.wp-block[data-i="${i}"]`);
  return true;
};

const cellAt = (cell, [days, hours]) => {
  const dates = [...new Set([...document.querySelectorAll('.wpc[data-date]')].map((c) => c.dataset.date))];
  const date = dates[dates.indexOf(cell.dataset.date) + days];
  return document.querySelector(`.wpc[data-date="${date}"][data-hour="${Number(cell.dataset.hour) + hours}"][tabindex]`);
};

const onCell = (el, e) => {
  if (MOVES[e.key]) { cellAt(el, MOVES[e.key])?.focus(); return true; }
  if (e.key !== 'Enter' && e.key !== ' ') return false;
  el.click();
  refocus(`.wpc[data-date="${el.dataset.date}"][data-hour="${el.dataset.hour}"]`);
  return true;
};

export const enableGridKeys = (root, week) => root.addEventListener('keydown', (e) => {
  const el = e.target;
  if (!(el instanceof HTMLElement) || e.altKey || e.ctrlKey || e.metaKey) return;
  const done = el.matches('.wp-block[data-i]') ? onBlock(week, el, e) : el.matches('.wpc[tabindex]') ? onCell(el, e) : false;
  if (done) e.preventDefault();
});
