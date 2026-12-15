// Pointer-based drag and drop (mouse, pen and touch).
// Mouse/pen: drag after a few pixels. Touch: grab the grip, or long-press the card.
import { parseZone } from '../lib/model.js';

const THRESHOLD = 6;
const HOLD_MS = 280;
const EDGE = 72;
const SPEED = 14;

export const enableDrag = (root, { onDrop }) => {
  let pending = null;
  let active = null;
  let suppressClick = false;
  let raf = 0;

  const zoneAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-drop]') ?? null;
  const setOver = (zone) => {
    if (active.zone === zone) return;
    active.zone?.classList.remove('over');
    zone?.classList.add('over');
    active = { ...active, zone };
  };
  const place = () => { active.ghost.style.transform = `translate(${active.x - active.dx}px, ${active.y - active.dy}px) rotate(1.5deg)`; };
  const autoScroll = () => {
    if (!active) return;
    const dy = active.y < EDGE ? -SPEED : active.y > window.innerHeight - EDGE ? SPEED : 0;
    if (dy) { window.scrollBy(0, dy); setOver(zoneAt(active.x, active.y)); }
    raf = requestAnimationFrame(autoScroll);
  };

  const start = () => {
    const { card, x, y } = pending;
    const rect = card.getBoundingClientRect();
    const ghost = card.cloneNode(true);
    ghost.classList.add('ghost');
    ghost.removeAttribute('data-item');
    ghost.style.width = `${rect.width}px`;
    document.body.append(ghost);
    card.classList.add('dragging');
    document.body.classList.add('is-dragging');
    active = { id: card.dataset.item, card, ghost, dx: x - rect.left, dy: y - rect.top, x, y, zone: null };
    pending = null;
    place();
    setOver(zoneAt(x, y));
    raf = requestAnimationFrame(autoScroll);
  };

  const cancelPending = () => { clearTimeout(pending?.timer); pending = null; };

  const finish = (drop) => {
    if (!active) { cancelPending(); return; }
    cancelAnimationFrame(raf);
    const { id, zone, card, ghost } = active;
    ghost.remove();
    card.classList.remove('dragging');
    zone?.classList.remove('over');
    document.body.classList.remove('is-dragging');
    active = null;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    if (drop && zone) onDrop(id, parseZone(zone.dataset));
  };

  const onDown = (e) => {
    if (e.button > 0 || active) return;
    const card = e.target.closest('[data-item]');
    if (!card || !root.contains(card) || e.target.closest('[data-nodrag]')) return;
    const viaGrip = Boolean(e.target.closest('[data-grip]'));
    pending = { card, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', timer: 0 };
    if (viaGrip) { e.preventDefault(); start(); return; }
    if (pending.touch) pending.timer = setTimeout(() => { if (pending) start(); }, HOLD_MS);
  };

  const onMove = (e) => {
    if (active) {
      active = { ...active, x: e.clientX, y: e.clientY };
      place();
      setOver(zoneAt(e.clientX, e.clientY));
      return;
    }
    if (!pending || Math.hypot(e.clientX - pending.x, e.clientY - pending.y) <= THRESHOLD) return;
    if (pending.touch) cancelPending(); else start();
  };

  root.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', () => finish(true));
  window.addEventListener('pointercancel', () => finish(false));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && active) finish(false); });
  document.addEventListener('touchmove', (e) => { if (active) e.preventDefault(); }, { passive: false });
  root.addEventListener('click', (e) => {
    if (!suppressClick) return;
    e.stopPropagation();
    e.preventDefault();
    suppressClick = false;
  }, true);
  root.addEventListener('contextmenu', (e) => { if (active || pending?.touch) e.preventDefault(); });
};
