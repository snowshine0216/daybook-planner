import test from 'node:test';
import assert from 'node:assert/strict';
import { setDraftField, setDraftFields, clearDraft, clearDraftPrefix, dirtyOf, getDraft, pendingCompletionIds } from '../../js/lib/drafts.js';
import { resolveExperiment, experimentOwnedBy } from '../../js/lib/practice.js';
import { periodRange } from '../../js/lib/dates.js';
import { reflectDeepView } from '../../js/views/reflect-deep.js';
import { reflectGridView } from '../../js/views/reflect-grid.js';
import { completionSheetView } from '../../js/views/completion.js';
import { DEFAULT_GRID_CELLS } from '../../js/lib/reflect-grid.js';

test('F4: entity-keyed drafts keep baseStamp stable and isolate modes, grid cells, dates, and completion tasks', () => {
  let d = setDraftField({}, 'day-2026-12-18:deep', 'event', 'Unsaved event', 'none');
  d = setDraftField(d, 'day-2026-12-18:deep', 'remindTomorrow', true, '1');
  d = setDraftField(d, 'day-2026-12-18:grid:c1', 'text', 'Cell 1 note', '1');
  d = setDraftFields(d, 'comp:t1', { accomplished: 'Only for Alpha', unfinished: '' });
  assert.equal(getDraft(d, 'day-2026-12-18:deep').baseStamp, 'none');
  assert.equal(dirtyOf(d, 'day-2026-12-18:deep').remindTomorrow, true);
  assert.equal(dirtyOf(d, 'day-2026-12-19:deep'), null);
  assert.equal(dirtyOf(d, 'day-2026-12-18:grid:c2'), null);
  assert.deepEqual(pendingCompletionIds(d, 't2'), ['t1']);
  assert.equal(dirtyOf(clearDraft(d, 'comp:t1'), 'comp:t1'), null);
  assert.equal(dirtyOf(clearDraftPrefix(d, 'day-2026-12-18:'), 'day-2026-12-18:deep'), null);
});

test('F5: resolveExperiment handles create, cancel, cross-template preservation, and deliberate replacement', () => {
  const ts = '2026-12-18T12:00:00Z';
  const deepExp = resolveExperiment(null, { sourceMode: 'deep', sourceDate: '2026-12-18', text: 'First', remindTomorrow: true }, ts);
  assert.equal(deepExp.text, 'First');
  assert.equal(experimentOwnedBy(deepExp, '2026-12-18', 'deep'), true);
  assert.equal(experimentOwnedBy(deepExp, '2026-12-18', 'grid'), false);
  // Cancel owned Deep experiment
  assert.equal(resolveExperiment(deepExp, { sourceMode: 'deep', sourceDate: '2026-12-18', text: 'Second', remindTomorrow: false }, ts), null);
  // Unrelated Grid edit preserves Deep experiment
  assert.deepEqual(resolveExperiment(deepExp, { sourceMode: 'grid', sourceDate: '2026-12-18', text: '', remindTomorrow: false }, ts), deepExp);
  // Grid experiment survives Deep empty-action save even with remindTomorrow=true
  const gridExp = resolveExperiment(null, { sourceMode: 'grid', sourceDate: '2026-12-18', text: 'Grid cue', remindTomorrow: true }, ts);
  assert.deepEqual(resolveExperiment(gridExp, { sourceMode: 'deep', sourceDate: '2026-12-18', text: '', remindTomorrow: true }, ts), gridExp);
  // Deliberate replacement from Deep with non-empty action updates shared experiment
  const replaced = resolveExperiment(gridExp, { sourceMode: 'deep', sourceDate: '2026-12-18', text: 'New Deep', remindTomorrow: true }, ts);
  assert.equal(replaced.sourceMode, 'deep');
  assert.equal(replaced.text, 'New Deep');
});

test('F1/F4/F5 views: entity-scoped keep keys, ownership-aware default checkbox, and draft recovery chips render cleanly', () => {
  const range = periodRange('day', '2026-12-18');
  const gridOwned = { id: range.id, experiment: { text: 'Grid cue', sourceDate: range.start, dueDate: '2026-12-19', sourceMode: 'grid' } };
  const deepHtml = reflectDeepView({ range, review: gridOwned, dayTasks: [], dueExperiment: null, tipState: { open: false }, status: null, drafts: {} });
  assert.doesNotMatch(deepHtml, /name="remindTomorrow"[^>]*checked/);
  assert.match(deepHtml, /当前已由「九宫格」安排明日提醒/);
  const gridHtml = reflectGridView({ range, review: gridOwned, gridTemplate: DEFAULT_GRID_CELLS, selectedCellId: 'c1', status: null, drafts: {} });
  assert.match(gridHtml, /name="remindTomorrow"[^>]*checked/);
  const compHtml = completionSheetView({ item: { id: 't2', title: 'Bravo' }, draft: null, error: null, busy: false, otherDrafts: [{ id: 't1', title: 'Alpha' }] });
  assert.match(compHtml, /data-keep="comp:t2:accomplished"/);
  assert.match(compHtml, /data-action="comp-resume" data-id="t1"/);
});
