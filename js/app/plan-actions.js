// Plan actions: intake (LLM via the gateway) → drafts → saved pursuits; pursuit edit / delete. Store writes only here.
// Each action is built from the same deps: { getState, setState, put, remove, toast, makeId, now, llm }.
import { buildIntakeMessages, parseIntake, reviewOutcome, INTAKE_VERSION } from '../lib/intake.js';
import { newPursuit, editPursuit, normalizePursuit, pursuitProblems } from '../lib/pursuits.js';

const BLANK = { kind: 'other', title: '', effortHours: 1, deadline: null, minSession: 1, maxSession: 2, resources: [], prerequisites: [] };
const nextDraftId = (drafts) => `d${drafts.reduce((m, d) => Math.max(m, Number(d.draftId.slice(1)) || 0), 0) + 1}`;
const firstProblem = (rows, today) => rows.flatMap((r, i) => pursuitProblems(normalizePursuit(r), today).map((p) => `Row ${i + 1}: ${p}.`))[0];
const setIntake = ({ setState }, patch) => setState((s) => ({ intake: { ...(s.intake ?? {}), ...patch } }));

// Outcome on the LLM call + a user span (time spent reviewing), both best effort.
const report = ({ getState, llm, now }, outcome, result) => {
  const i = getState().intake;
  if (i?.callId) llm.outcome(i.callId, { user: outcome });
  if (i?.traceId && i.readyAt) {
    llm.span({ traceId: i.traceId, parentId: i.callId ?? null, name: 'intake.review', kind: 'user', totalMs: Date.parse(now()) - Date.parse(i.readyAt), result });
  }
};

const understand = (deps) => async (text, model) => {
  if (!text.trim()) { deps.toast('Type a few goals first.'); return; }
  const { today, intake: old } = deps.getState();
  if (old?.status === 'ready' && old.callId) report(deps, { action: 'regenerated', proposed: old.proposed?.length ?? 0 }, { saved: 0 });
  deps.setState({ intake: { status: 'running', text, model }, intakeModel: model });
  const r = await deps.llm.call('intake.parse', { model, messages: buildIntakeMessages(text, today), json: true, promptVersion: INTAKE_VERSION });
  if (!r.ok) { setIntake(deps, { status: 'error', error: r.error ?? r.status, traceId: r.traceId ?? null }); return; }
  const { drafts, warnings } = parseIntake(r.json, { text, today });
  setIntake(deps, { status: 'ready', drafts, proposed: drafts, warnings, callId: r.id, traceId: r.traceId, ms: r.ms, readyAt: deps.now() });
};

const saveDrafts = (deps) => async (rows) => {
  const problem = firstProblem(rows, deps.getState().today);
  if (problem) { deps.toast(problem); return; }
  const ids = Object.fromEntries(rows.map((r) => [r.draftId, r.savedAs ?? deps.makeId('pur')]));
  const docs = rows.map((r) => newPursuit({ ...r, prerequisites: (r.prerequisites ?? []).map((d) => ids[d]).filter(Boolean) }, deps.now(), ids[r.draftId]));
  const written = await Promise.all(docs.map((d) => deps.put('pursuits', d)));
  // The store already said why. The drafts stay, keeping their ids, so a retry overwrites instead of duplicating.
  if (!written.every(Boolean)) { setIntake(deps, { drafts: rows.map((r) => ({ ...r, savedAs: ids[r.draftId] })) }); return; }
  report(deps, { action: 'saved', ...reviewOutcome(deps.getState().intake?.proposed ?? [], rows) }, { saved: docs.length });
  deps.setState((s) => ({ intake: null, intakeRound: (s.intakeRound ?? 0) + 1 }));
  deps.toast(`Saved ${docs.length} pursuit${docs.length === 1 ? '' : 's'}.`);
};

// Add / drop take the rows as typed (when the form is open), so the re-render shows the user's values.
const addDraft = ({ setState }) => (typed) => setState((s) => {
  const drafts = typed ?? s.intake?.drafts ?? [];
  return { intake: { status: 'ready', warnings: [], proposed: [], ...(s.intake ?? {}), drafts: [...drafts, { ...BLANK, draftId: nextDraftId(drafts) }] } };
});

const savePursuit = (deps) => async (id, patch) => {
  const p = deps.getState().pursuits.find((x) => x.id === id);
  if (!p) return;
  const next = editPursuit(p, patch, deps.now());
  const problem = pursuitProblems(next, next.deadline !== p.deadline ? deps.getState().today : null)[0];
  if (problem) { deps.toast(`Not saved: ${problem}.`); return; }
  if (!(await deps.put('pursuits', next))) return; // the store said why; the form keeps the typed values
  deps.setState({ editingPursuit: null });
};

const deletePursuit = (deps) => (id) => {
  const p = deps.getState().pursuits.find((x) => x.id === id);
  if (!p) return;
  const gone = deps.forgetPursuit?.(id) ?? 0; // an open proposal drops its blocks (T6 grade S4), said in the same toast
  deps.remove('pursuits', id);
  deps.toast(`Deleted “${p.title}”.${gone ? ` Its ${gone} block${gone === 1 ? '' : 's'} left the proposed week.` : ''}`, () => deps.put('pursuits', p));
};

export const createPlanActions = (deps) => ({
  understand: understand(deps),
  saveDrafts: saveDrafts(deps),
  discardIntake: () => { report(deps, { action: 'discarded' }, { saved: 0 }); deps.setState({ intake: null }); },
  addDraft: addDraft(deps),
  dropDraft: (id, typed) => setIntake(deps, { drafts: (typed ?? deps.getState().intake?.drafts ?? []).filter((d) => d.draftId !== id)
    .map((d) => ({ ...d, prerequisites: (d.prerequisites ?? []).filter((p) => p !== id) })) }),
  savePursuit: savePursuit(deps),
  deletePursuit: deletePursuit(deps),
});
