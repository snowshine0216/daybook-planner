// Free-time editor event helpers (Settings & Plan pre-arrange).
const value = (form, name) => form.elements.namedItem(name)?.value ?? '';

const copyFreeDays = (btn, src, dsts) => {
  const form = btn?.closest('form');
  const val = form?.elements.namedItem(`day.${src}`)?.value ?? '';
  if (form) dsts.forEach((d) => { const el = form.elements.namedItem(`day.${d}`); if (el) el.value = val; });
};

export const readFreeForm = (f) => ({
  scope: value(f, 'scope') || 'default',
  rangeId: value(f, 'rangeId'),
  from: value(f, 'from'),
  to: value(f, 'to'),
  label: value(f, 'label'),
  cap: value(f, 'cap'),
  dayStartHour: value(f, 'dayStartHour'),
  dayEndHour: value(f, 'dayEndHour'),
  byDayText: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, value(f, `day.${d}`)])),
});

export const freeTimeHandlers = ({ setState, settings }) => ({
  'plan-free-toggle': () => setState((s) => ({ freeEditorOpen: !s.freeEditorOpen, editingFreeRange: s.freeEditorOpen ? null : s.editingFreeRange })),
  'ft-copy-weekdays': (_d, btn) => copyFreeDays(btn, 1, [2, 3, 4, 5]),
  'ft-copy-weekend': (_d, btn) => copyFreeDays(btn, 6, [0]),
  'ft-range-edit': (d) => {
    setState({ editingFreeRange: d.id, freeEditorOpen: true });
    requestAnimationFrame(() => document.querySelector('.ft-editing-bar')?.scrollIntoView({ block: 'nearest' }));
  },
  'ft-range-cancel': () => setState({ editingFreeRange: null }),
  'ft-range-del': (d) => settings.deleteFreeRange(d.id),
});

export const freeTimeChange = ({ getState, setState }) => (el) => {
  if (el.dataset.ftScope === undefined) return false;
  if (el.value === 'default' && getState().editingFreeRange) { setState({ editingFreeRange: null }); return true; }
  const form = el.closest('form');
  form?.querySelectorAll('[data-ft-range]').forEach((n) => { n.hidden = el.value !== 'range'; });
  const rid = form?.elements.namedItem('rangeId');
  if (rid && el.value !== 'range') rid.value = '';
  return true;
};
