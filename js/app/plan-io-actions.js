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

// Writes go in batches of 25, one batch at a time, so a big file cannot flood the browser (T8 grade S1). The first failed
// batch stops the merge and every document written so far is removed again: all or nothing.
const BATCH = 25;
const batches = (list) => Array.from({ length: Math.ceil(list.length / BATCH) }, (_, i) => list.slice(i * BATCH, (i + 1) * BATCH));
const inBatches = (list, fn) => batches(list).reduce(async (prev, batch) => {
  const done = await prev;
  if (!done.ok) return done;
  const ok = (await Promise.all(batch.map(fn))).every(Boolean);
  return { ok, tried: done.tried + batch.length };
}, Promise.resolve({ ok: true, tried: 0 }));

const writeAll = async (deps, writes) => {
  const r = await inBatches(writes, ([c, d]) => deps.put(c, d));
  if (r.ok) return { ok: true };
  await inBatches(writes.slice(0, r.tried), ([c, d]) => deps.remove(c, d.id).then(() => true));
  return { ok: false, tried: r.tried };
};

const merge = (deps) => async () => {
  const p = deps.getState().planImport;
  if (p?.status !== 'preview') return;
  deps.setState({ planImport: { ...p, status: 'merging' } });
  const snapshot = await deps.planApi.snapshot();
  if (!snapshot) { deps.setState({ planImport: p }); deps.toast('Could not take a snapshot first, so nothing was merged.'); return; }
  const { writes } = mergePlan(p.plan, deps.getState(), deps.makeId);
  const saved = await writeAll(deps, writes);
  if (!saved.ok) {
    deps.setState({ planImport: p });
    deps.toast(`Could not save ${p.fileName}: the ${saved.tried} documents written were removed again. Your plan is as before (snapshot ${snapshot}).`);
    return;
  }
  deps.setState({ planImport: null });
  const undo = () => inBatches(writes, ([c, d]) => deps.remove(c, d.id).then(() => true)).then(() => deps.toast(`Undone: the merge of ${p.fileName} was removed.`));
  deps.toast(`Merged ${p.fileName}: ${countText(p.diff.add)}.`, undo);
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
