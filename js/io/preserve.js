// Keep only dirty unsaved controls and focus across re-renders, keyed by entity scope (F1, F2, F4).
const isCheck = (el) => el.type === 'checkbox' || el.type === 'radio';

const keepKey = (el) => (el.dataset?.keep ? `k:${el.dataset.keep}` : (el.id ? `id:${el.id}` : null));

const isDirty = (el) => {
  if (isCheck(el)) return el.checked !== el.defaultChecked;
  if (el.tagName === 'SELECT') {
    const opt = el.options?.[el.selectedIndex];
    return Boolean(opt && opt.defaultSelected === false);
  }
  return el.value !== el.defaultValue;
};

const findByKey = (root, key) => {
  if (key.startsWith('k:')) return root.querySelector(`[data-keep="${CSS.escape(key.slice(2))}"]`);
  return root.querySelector(`#${CSS.escape(key.slice(3))}`);
};

export const captureDrafts = (root) => {
  const active = document.activeElement;
  const activeKey = active && root.contains(active) ? keepKey(active) : null;
  const fields = [...root.querySelectorAll('[data-keep]')]
    .filter((el) => keepKey(el) && isDirty(el))
    .map((el) => ({ key: keepKey(el), check: isCheck(el), val: isCheck(el) ? el.checked : el.value }));
  return {
    fields,
    activeKey,
    selection: activeKey && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null,
  };
};

export const restoreDrafts = (root, snap) => {
  snap.fields.forEach(({ key, check, val }) => {
    const el = findByKey(root, key);
    if (!el) return;
    if (check) el.checked = Boolean(val);
    else el.value = val;
  });
  const el = snap.activeKey && findByKey(root, snap.activeKey);
  if (!el) return;
  el.focus({ preventScroll: true });
  if (snap.selection && typeof el.setSelectionRange === 'function') {
    try { el.setSelectionRange(...snap.selection); } catch { /* type without selection */ }
  }
};

// A native file chooser belongs to its input node. Reuse that node while its view remains mounted so a collection
// update cannot detach it before the chooser dispatches change to the document's delegated listener.
export const replaceView = (root, html) => {
  const files = [...root.querySelectorAll('input[type="file"][id]')];
  root.innerHTML = html;
  files.forEach((input) => {
    const next = root.querySelector(`input[type="file"]#${CSS.escape(input.id)}`);
    if (next) next.replaceWith(input);
  });
};
