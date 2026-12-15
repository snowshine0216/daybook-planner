// Keep unsaved text and focus across re-renders of a region.
export const captureDrafts = (root) => {
  const active = document.activeElement;
  const inside = active && root.contains(active) && active.id;
  return {
    fields: [...root.querySelectorAll('[data-keep]')].filter((el) => el.id).map((el) => [el.id, el.value]),
    activeId: inside ? active.id : null,
    selection: inside && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null,
  };
};

export const restoreDrafts = (root, snap) => {
  const find = (id) => root.querySelector(`#${CSS.escape(id)}`);
  snap.fields.forEach(([id, value]) => { const el = find(id); if (el) el.value = value; });
  const el = snap.activeId && find(snap.activeId);
  if (!el) return;
  el.focus({ preventScroll: true });
  if (snap.selection && typeof el.setSelectionRange === 'function') {
    try { el.setSelectionRange(...snap.selection); } catch { /* type without selection */ }
  }
};
