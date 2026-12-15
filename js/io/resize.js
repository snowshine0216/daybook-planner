// Drag a task's bottom edge in Day view to change its length in whole hours.
import { clampHours } from '../lib/model.js';

const zoneAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-drop="slot"]') ?? null;
const spanOf = (box) => Number(box.style.gridRowEnd.replace('span', '').trim()) || 1;

// Hours from the start row to the row under the pointer, inclusive.
const hoursAt = (state, x, y) => {
  const zone = zoneAt(x, y);
  if (!zone || zone.dataset.slot === '' || zone.dataset.date !== state.date) return state.hours;
  return clampHours(Number(zone.dataset.slot) - state.start + 1, state.start);
};

export const enableResize = (root, { onResize }) => {
  let state = null;

  const preview = (hours) => {
    state.box.style.gridRowEnd = `span ${hours}`;
    state = { ...state, hours };
  };

  const finish = (commit) => {
    if (!state) return;
    const { id, box, original, hours } = state;
    box.classList.remove('resizing');
    document.body.classList.remove('is-resizing');
    state = null;
    if (commit && hours !== original) { onResize(id, hours); return; }
    box.style.gridRowEnd = `span ${original}`;
  };

  root.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('[data-resize]');
    const box = handle?.closest('.tl-item');
    const zone = box && box.parentElement.querySelector('[data-drop="slot"]');
    if (!box || e.button > 0) return;
    e.preventDefault();
    const original = spanOf(box);
    state = { id: handle.dataset.id, box, date: zone?.dataset.date, start: Number(box.dataset.start), original, hours: original };
    box.classList.add('resizing');
    document.body.classList.add('is-resizing');
  });
  window.addEventListener('pointermove', (e) => { if (state) preview(hoursAt(state, e.clientX, e.clientY)); });
  window.addEventListener('pointerup', () => finish(true));
  window.addEventListener('pointercancel', () => finish(false));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); });
  document.addEventListener('touchmove', (e) => { if (state) e.preventDefault(); }, { passive: false });
};
