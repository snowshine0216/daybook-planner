// Plan tab DOM events → plan actions. Reads form fields; no logic beyond collecting values.
const val = (form, name) => form.elements.namedItem(name)?.value ?? '';
const FIELDS = ['kind', 'title', 'effortHours', 'deadline', 'minSession', 'maxSession', 'resources'];

const readRow = (form, prefix, base) => {
  const v = Object.fromEntries(FIELDS.map((f) => [f, val(form, `${prefix}.${f}`)]));
  return { ...base, ...v, effortHours: Number(v.effortHours), minSession: Number(v.minSession), maxSession: Number(v.maxSession),
    deadline: v.deadline || null, resources: v.resources.split(/\s+/).filter(Boolean) };
};

// The draft rows as typed: add / drop re-render the form, so they take the typed values with them.
const typedDrafts = (getState) => {
  const form = document.getElementById('intake-drafts');
  const drafts = getState().intake?.drafts;
  return form && drafts ? drafts.map((d) => readRow(form, d.draftId, d)) : undefined;
};

export const planHandlers = ({ getState, setState, plan }) => ({
  'intake-run': () => plan.understand(document.querySelector('[data-intake-text]')?.value ?? '', document.getElementById('intake-model')?.value ?? getState().intakeModel),
  'intake-discard': () => plan.discardIntake(),
  'draft-add': () => plan.addDraft(typedDrafts(getState)),
  'draft-drop': (d) => plan.dropDraft(d.id, typedDrafts(getState)),
  'pursuit-edit': (d) => setState({ editingPursuit: d.id }),
  'pursuit-cancel': () => setState({ editingPursuit: null }),
  'pursuit-del': (d) => plan.deletePursuit(d.id),
  'arrange-run': () => plan.arrange(document.getElementById('plan-model')?.value ?? getState().planModel, Number(document.getElementById('plan-cap')?.value) || getState().planCap),
  'arrange-accept': () => plan.acceptArrangement(),
  'arrange-discard': () => plan.discardArrangement(),
  ...weekHandlers(plan.week),
});

// Proposed-week grid (T6). Cells carry date/slot (or hour), blocks carry their index.
const weekHandlers = (week) => ({
  'wp-mode': (d) => week.setMode(d.mode),
  'wp-shorter': (d) => week.nudge(Number(d.i), -1),
  'wp-longer': (d) => week.nudge(Number(d.i), 1),
  'wp-remove': (d) => week.remove(Number(d.i)),
  'wp-add': (d) => week.add(document.getElementById('wp-pursuit')?.value ?? '', d.date, Number(d.slot)),
  'wp-free': (d) => week.toggleFree(d.date, Number(d.slot)),
  'wp-undo': () => week.undo(),
  'wp-free-save': (d) => week.saveFree(d.kind),
});

// The cap box has no draft restore (a stale default once overwrote a late-loaded cap, T7 re-grade NEW-3): it saves on change.
export const planChange = (plan) => (el) => {
  if (el.id !== 'plan-cap') return false;
  plan.setCap(el.value);
  return true;
};

export const planForms = ({ getState, plan }) => ({
  'intake-save': (f) => plan.saveDrafts((getState().intake?.drafts ?? []).map((d) => readRow(f, d.draftId, d))),
  'pursuit-save': (f) => plan.savePursuit(f.dataset.id, readRow(f, `pe-${f.dataset.id}`, {})),
});
