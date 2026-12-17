// Drag a task's bottom edge in Day view to change its length in 15-minute increments.
import { clampDurationMin, SNAP_MIN } from '../lib/time.js';

const zoneAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-drop="slot"]') ?? null;

const durationAt = (state, x, y) => {
  const zone = zoneAt(x, y);
  if (!zone || !zone.dataset.min || zone.dataset.date !== state.date) return state.durationMin;
  const endMin = Number(zone.dataset.min) + SNAP_MIN;
  const raw = Math.max(SNAP_MIN, endMin - state.startMin);
  return clampDurationMin(raw, state.startMin);
};

const spanFor = (startMin, durationMin) => Math.max(1, Math.ceil((startMin + durationMin) / SNAP_MIN) - Math.floor(startMin / SNAP_MIN));

const startResize = (e) => {
  const handle = e.target.closest('[data-resize]');
  const box = handle?.closest('.tl-item');
  const zone = box && box.parentElement.querySelector('[data-drop="slot"]');
  if (!box || e.button > 0) return null;
  e.preventDefault();
  const startMin = Number(box.dataset.startMin);
  const original = Number(box.dataset.durMin) || 60;
  box.classList.add('resizing');
  document.body.classList.add('is-resizing');
  return { id: handle.dataset.id, box, date: zone?.dataset.date, startMin, original, durationMin: original };
};

const finishResize = (state, commit, onResize) => {
  const { id, box, original, startMin, durationMin } = state;
  box.classList.remove('resizing');
  document.body.classList.remove('is-resizing');
  if (commit && durationMin !== original) { onResize(id, durationMin); return; }
  box.style.gridRowEnd = `span ${spanFor(startMin, original)}`;
};

export const enableResize = (root, { onResize }) => {
  let state = null;
  const preview = (durationMin) => {
    state.box.style.gridRowEnd = `span ${spanFor(state.startMin, durationMin)}`;
    state = { ...state, durationMin };
  };
  const finish = (commit) => { if (!state) return; const cur = state; state = null; finishResize(cur, commit, onResize); };
  root.addEventListener('pointerdown', (e) => { const next = startResize(e); if (next) state = next; });
  window.addEventListener('pointermove', (e) => { if (state) preview(durationAt(state, e.clientX, e.clientY)); });
  window.addEventListener('pointerup', () => finish(true));
  window.addEventListener('pointercancel', () => finish(false));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); });
  document.addEventListener('touchmove', (e) => { if (state) e.preventDefault(); }, { passive: false });
};
