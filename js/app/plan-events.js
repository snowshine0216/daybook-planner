// Plan tab DOM events → plan actions. Reads form fields; no logic beyond collecting values.
const val = (form, name) => form.elements.namedItem(name)?.value ?? '';
const FIELDS = ['kind', 'title', 'effortHours', 'deadline', 'minSession', 'maxSession', 'resources'];

const readRow = (form, prefix, base) => {
  const v = Object.fromEntries(FIELDS.map((f) => [f, val(form, `${prefix}.${f}`)]));
  return { ...base, ...v, effortHours: Number(v.effortHours), minSession: Number(v.minSession), maxSession: Number(v.maxSession),
    deadline: v.deadline || null, resources: v.resources.split(/\s+/).filter(Boolean) };
};

export const planHandlers = ({ getState, setState, plan }) => ({
  'intake-run': () => plan.understand(document.querySelector('[data-intake-text]')?.value ?? '', document.getElementById('intake-model')?.value ?? getState().intakeModel),
  'intake-discard': () => plan.discard(),
  'draft-add': () => plan.addDraft(),
  'draft-drop': (d) => plan.dropDraft(d.id),
  'pursuit-edit': (d) => setState({ editingPursuit: d.id }),
  'pursuit-cancel': () => setState({ editingPursuit: null }),
  'pursuit-del': (d) => plan.deletePursuit(d.id),
  'arrange-run': () => plan.arrange(document.getElementById('plan-model')?.value ?? getState().planModel, Number(document.getElementById('plan-cap')?.value) || getState().planCap),
  'arrange-accept': () => plan.accept(),
  'arrange-discard': () => plan.discard(),
});

export const planForms = ({ getState, plan }) => ({
  'intake-save': (f) => plan.saveDrafts((getState().intake?.drafts ?? []).map((d) => readRow(f, d.draftId, d))),
  'pursuit-save': (f) => plan.savePursuit(f.dataset.id, readRow(f, `pe-${f.dataset.id}`, {})),
});
