import test from 'node:test';
import assert from 'node:assert/strict';
import { periodRange } from '../../js/lib/dates.js';
import { upsertReview, patchReviewSection, stampOfReview } from '../../js/lib/reviews.js';
import { createExperiment, dueExperimentFor, recordFollowup, periodExperiments, previousPeriodMethod } from '../../js/lib/practice.js';
import { DEEP_STAGES, TIP_GROUPS, tipFor } from '../../js/lib/reflect-prompts.js';
import { DEFAULT_GRID_CELLS, STANDARD_STARTERS, cellsForReview, updateGridCell, buildGridTemplateDoc } from '../../js/lib/reflect-grid.js';
import { recall } from '../../js/lib/notes.js';

const NOW = '2026-12-18T12:00:00.000Z';

test('R5: patchReviewSection preserves sibling sections and increments monotonic rev', () => {
  const r = periodRange('day', '2026-12-18');
  const a = upsertReview(null, r, { wins: 'Win 1', blockers: '', focus: '' }, NOW);
  assert.equal(a.rev, 1);
  assert.equal(stampOfReview(a), '1');
  const b = patchReviewSection(a, r, 'deep', { event: '评审沟通', nextAction: '先问目标' }, NOW);
  assert.equal(b.rev, 2);
  assert.equal(b.wins, 'Win 1');
  assert.equal(b.deep.event, '评审沟通');
  const c = patchReviewSection(b, r, 'quick', { wins: 'Win 2', blockers: 'B', focus: 'F' }, NOW);
  assert.equal(c.rev, 3);
  assert.equal(c.deep.event, '评审沟通');
  assert.equal(c.wins, 'Win 2');
});

test('R6: next-day experiment appears only on exact next local date, snapshots wording, and never rolls over', () => {
  const d31 = periodRange('day', '2026-12-31');
  const exp = createExperiment({ text: '下次先问目标', sourceDate: '2026-12-31', sourceMode: 'deep' }, NOW);
  assert.equal(exp.dueDate, '2027-01-01');
  const rev31 = patchReviewSection(null, d31, 'experiment', exp, NOW);
  assert.equal(dueExperimentFor([rev31], '2026-12-31'), null);
  assert.equal(dueExperimentFor([rev31], '2027-01-02'), null);
  const due = dueExperimentFor([rev31], '2027-01-01');
  assert.equal(due.text, '下次先问目标');
  assert.equal(due.followup, null);
  const rev01 = recordFollowup(null, periodRange('day', '2027-01-01'), due, { outcome: 'tried', note: '三分钟排除了方案' }, '2027-01-01T10:00:00Z');
  const edited31 = patchReviewSection(rev31, d31, 'experiment', { ...exp, text: '修改后的说法' }, '2027-01-02T00:00:00Z');
  assert.equal(dueExperimentFor([edited31, rev01], '2027-01-01').followup.actionText, '下次先问目标');
});

test('R7/R8: prompts cover all 5 groups and 9-cell grid preserves historical labels after default layout changes', () => {
  assert.equal(DEEP_STAGES.length, 4);
  assert.equal(TIP_GROUPS.length, 5);
  assert.equal(tipFor('judge', 0).id, tipFor('judge', 2).id);
  assert.equal(DEFAULT_GRID_CELLS.length, 9);
  assert.equal(STANDARD_STARTERS.length, 3);
  const cells = updateGridCell(null, DEFAULT_GRID_CELLS, 'c1', { title: '积极主动', prompt: '可控部分？', text: '主动复盘', custom: true });
  const day1 = patchReviewSection(null, periodRange('day', '2026-12-18'), 'grid', { cells }, NOW);
  const newDefault = buildGridTemplateDoc(updateGridCell(null, DEFAULT_GRID_CELLS, 'c1', { title: '新标准', prompt: '新问题', text: '', custom: true }), NOW).cells;
  assert.equal(cellsForReview(day1, newDefault)[0].title, '积极主动');
  assert.equal(cellsForReview(null, newDefault)[0].title, '新标准');
});

test('R9/R10: periodExperiments separates unanswered from not-tried; Recall finds user text without canned tips', () => {
  const r1 = patchReviewSection(null, periodRange('day', '2026-12-14'), 'experiment', createExperiment({ text: '动作A', sourceDate: '2026-12-14' }, NOW), NOW);
  const r2 = patchReviewSection(null, periodRange('day', '2026-12-15'), 'experiment', createExperiment({ text: '动作B', sourceDate: '2026-12-15' }, NOW), NOW);
  const r3 = recordFollowup(null, periodRange('day', '2026-12-16'), dueExperimentFor([r2], '2026-12-16'), { outcome: 'not-tried', note: '忙忘了' }, NOW);
  const wk = periodRange('week', '2026-12-16');
  const list = periodExperiments([r1, r2, r3], wk);
  assert.equal(list.length, 2);
  assert.equal(list[0].outcome, null);
  assert.equal(list[1].outcome, 'not-tried');
  const prevWk = patchReviewSection(null, periodRange('week', '2026-12-09'), 'retro', { nextMethod: '下周先写假设' }, NOW);
  assert.equal(previousPeriodMethod([prevWk], wk).nextMethod, '下周先写假设');

  const gridDay = patchReviewSection(null, periodRange('day', '2026-12-18'), 'grid', {
    cells: updateGridCell(null, DEFAULT_GRID_CELLS, 'c4', { text: '独一无二九宫格暗号' }),
  }, NOW);
  const hits = recall('独一无二九宫格暗号', { items: [], notes: [], reviews: [gridDay] });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].reflectMode, 'grid');
  assert.equal(recall('黄金思维圈', { items: [], notes: [], reviews: [gridDay] }).length, 0);
});
