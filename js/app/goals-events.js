// Goals tab DOM events (T7) → roadmap actions. Reads fields only; no logic beyond collecting values.
export const goalsHandlers = ({ getState, setState, roadmap, io }) => ({
  'rm-run': () => roadmap.breakdown(document.querySelector('[data-roadmap-text]')?.value ?? '', document.getElementById('roadmap-model')?.value ?? getState().roadmapModel),
  'rm-zoom': (d) => setState({ rmZoom: d.zoom }),
  'rm-add-ms': (d) => roadmap.addMilestone(d.goal),
  'rm-add-pursuit': (d) => roadmap.addPursuit(d.milestone),
  'rm-add-goal': () => roadmap.addGoal(),
  'rm-option': (d) => roadmap.edit(d.kind, d.key, d.field, d.value),
  'rm-remove': (d) => roadmap.remove(d.kind, d.key),
  'rm-undo': () => roadmap.undo(),
  'rm-accept': () => roadmap.accept(),
  'rm-discard': () => roadmap.discard(),
  'plan-export': () => io.exportJson(),
  'plan-report': () => io.exportReport(),
  'plan-merge': () => io.merge(),
  'plan-replace': () => io.replace(document.getElementById('plan-replace-typed')?.value.trim() ?? ''),
  'plan-import-cancel': () => io.cancel(),
});

// The plan file input: read the chosen file and open the preview; the input is cleared so the same file can be chosen again.
export const planFileChange = (io) => (el) => {
  if (el.id !== 'plan-import-file' || !el.files?.[0]) return false;
  const file = el.files[0];
  file.text().then((text) => io.openImport(text, file.name));
  el.value = '';
  return true;
};

// A changed tree input: week targets carry data-week; every other row edits one field of one row.
export const goalsChange = (roadmap) => (el) => {
  const d = el.dataset;
  if (d.msDone) { roadmap.tickMilestone(d.msDone, el.checked); return true; }
  if (!d.rm) return false;
  if (d.rm === 'target') roadmap.setTarget(d.key, d.week, Number(el.value));
  else roadmap.edit(d.rm, d.key, d.field, el.value);
  return true;
};
