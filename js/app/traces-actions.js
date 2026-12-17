// Traces screen actions (T9): read traces, filter, open a call with its pipeline, label it (saved to the trace file), promote.
const setTrace = (deps, id, patch) => deps.setState((s) => ({ traces: s.traces.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));

const load = (deps) => async () => {
  if (!deps.getState().traces.length) deps.setState({ tracesStatus: 'loading' });
  const list = await deps.api.list();
  if (!list) { deps.setState({ tracesStatus: 'ready' }); deps.toast('Could not read the traces: they live on the local server (npm start).'); return; }
  deps.setState({ traces: list, tracesStatus: 'ready' });
};

const open = (deps) => async (id) => {
  const t = deps.getState().traces.find((x) => x.id === id);
  if (!t) return;
  const calls = deps.getState().traces.filter((x) => x.traceId === t.traceId);
  deps.setState({ traceOpen: { id, calls, spans: [] } });
  const spans = (await deps.api.spans(t.traceId)) ?? [];
  deps.setState((s) => (s.traceOpen?.id === id ? { traceOpen: { id, calls, spans } } : {}));
};

const saveLabels = async (deps, id, labels) => {
  if (!(await deps.api.setLabels(id, labels))) { deps.toast('The label was not saved.'); return; }
  setTrace(deps, id, { labels });
};

const addLabel = (deps) => async (id, raw) => {
  const label = String(raw ?? '').trim();
  const t = deps.getState().traces.find((x) => x.id === id);
  if (!t || !label || (t.labels ?? []).includes(label)) return;
  await saveLabels(deps, id, [...(t.labels ?? []), label]);
};

const removeLabel = (deps) => async (id, label) => {
  const t = deps.getState().traces.find((x) => x.id === id);
  if (t) await saveLabels(deps, id, (t.labels ?? []).filter((l) => l !== label));
};

const promote = (deps) => async (id) => {
  const r = await deps.api.promote(id);
  deps.toast(!r ? 'Could not promote this call.' : r.existed ? `Already an eval case: ${r.file}` : `Promoted to an eval case (no gold yet; write it in a separate pass): ${r.file}`);
};

export const createTracesActions = (deps) => ({
  load: load(deps),
  filter: (name, value) => deps.setState((s) => ({ traceFilters: { ...s.traceFilters, [name]: value } })),
  open: open(deps),
  close: () => deps.setState({ traceOpen: null }),
  addLabel: addLabel(deps),
  removeLabel: removeLabel(deps),
  promote: promote(deps),
});
