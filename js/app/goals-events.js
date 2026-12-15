// Goals tab DOM events (T7) → roadmap actions. Reads fields only; no logic beyond collecting values.
export const goalsHandlers = ({ getState, setState, roadmap }) => ({
  'rm-run': () => roadmap.breakdown(document.querySelector('[data-roadmap-text]')?.value ?? '', document.getElementById('roadmap-model')?.value ?? getState().roadmapModel),
  'rm-zoom': (d) => setState({ rmZoom: d.zoom }),
  'rm-add-ms': (d) => roadmap.addMilestone(d.goal),
  'rm-remove': (d) => roadmap.remove(d.kind, d.key),
  'rm-undo': () => roadmap.undo(),
  'rm-accept': () => roadmap.accept(),
  'rm-discard': () => roadmap.discard(),
});

// A changed tree input: week targets carry data-week; every other row edits one field of one row.
export const goalsChange = (roadmap) => (el) => {
  const d = el.dataset;
  if (!d.rm) return false;
  if (d.rm === 'target') roadmap.setTarget(d.key, d.week, Number(el.value));
  else roadmap.edit(d.rm, d.key, d.field, el.value);
  return true;
};
