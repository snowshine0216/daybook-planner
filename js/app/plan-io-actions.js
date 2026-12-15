// Plan file actions (T8): export JSON / Markdown, open a file → preview, merge (snapshot first, all or nothing, undo),
// replace (one-way door: typed REPLACE, local server only, snapshot taken by the server).
import { exportPlan, parsePlanFile, diffImport, mergePlan, replaceLists, countText } from '../lib/plan-io.js';
import { planReport } from '../lib/plan-report.js';

const LISTS = ['goals', 'milestones', 'pursuits', 'weekTargets', 'items'];

const isRoadmapText = (name) => /\.(md|markdown|txt)$/i.test(name ?? '');

const openImport = (deps) => (text, fileName) => {
  if (isRoadmapText(fileName)) {
    // A new round gives the roadmap box a new id, so the kept (typed) draft does not overwrite the file's text.
    deps.setState((s) => ({ planImport: null, roadmap: { status: 'draft', text }, roadmapRound: (s.roadmapRound ?? 0) + 1 }));
    deps.toast(`Roadmap text loaded from ${fileName}: press “Break it down”.`);
    return;
  }
  const parsed = parsePlanFile(text);
  deps.setState({ planImport: parsed.ok ? { status: 'preview', fileName, plan: parsed.plan, diff: diffImport(parsed.plan, deps.getState()) }
    : { status: 'error', fileName, errors: parsed.errors } });
};

const writeAll = async (deps, writes) => {
  const ok = await Promise.all(writes.map(([c, d]) => deps.put(c, d)));
  if (ok.every(Boolean)) return true;
  writes.forEach(([c, d]) => deps.remove(c, d.id)); // all or nothing
  return false;
};

const merge = (deps) => async () => {
  const p = deps.getState().planImport;
  if (p?.status !== 'preview') return;
  deps.setState({ planImport: { ...p, status: 'merging' } });
  const snapshot = await deps.planApi.snapshot();
  if (!snapshot) { deps.setState({ planImport: p }); deps.toast('Could not take a snapshot first, so nothing was merged.'); return; }
  const { writes } = mergePlan(p.plan, deps.getState(), deps.makeId);
  if (!(await writeAll(deps, writes))) { deps.setState({ planImport: p }); return; }
  deps.setState({ planImport: null });
  deps.toast(`Merged ${p.fileName}: ${countText(p.diff.add)}.`, () => writes.forEach(([c, d]) => deps.remove(c, d.id)));
};

const replace = (deps) => async (typed) => {
  const s = deps.getState();
  const p = s.planImport;
  if (p?.status !== 'preview') return;
  if (typed !== 'REPLACE') { deps.toast('Type REPLACE (capitals) to replace your plan with this file.'); return; }
  if (s.store?.kind !== 'server') { deps.toast('Replace needs the local server (npm start), which keeps a snapshot first.'); return; }
  const snapshot = await deps.planApi.replace(replaceLists(p.plan, s));
  if (!snapshot) { deps.toast('The server did not replace the plan; nothing changed.'); return; }
  deps.refresh(LISTS);
  deps.setState({ planImport: null });
  deps.toast(`Plan replaced by ${p.fileName}. The old plan is in snapshot ${snapshot}.`);
};

export const createPlanIoActions = (deps) => ({
  exportJson: () => { const s = deps.getState(); deps.download(`daybook-plan-${s.today}.json`, `${JSON.stringify(exportPlan(s, deps.now()), null, 2)}\n`, 'application/json'); },
  exportReport: () => { const s = deps.getState(); deps.download(`daybook-progress-${s.today}.md`, planReport(s, deps.now()), 'text/markdown'); },
  openImport: openImport(deps),
  merge: merge(deps),
  replace: replace(deps),
  cancel: () => deps.setState({ planImport: null }),
});
