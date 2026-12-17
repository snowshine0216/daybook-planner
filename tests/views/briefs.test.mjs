// Brief cards (T14) on today's Day view: pace from code, the facts, the checked text (or why it is left out), regenerate,
// and the Sunday check-in proposal with Apply / Dismiss / Undo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefsView } from '../../js/views/briefs.js';

const goals = [{ title: 'Thesis <1>', status: 'behind', pace: 'behind 2h', doneHours: 3, expectedHours: 5 }, { title: 'Spanish', status: 'on_track', pace: 'on track', doneHours: 1, expectedHours: 1 }];
const MORNING = { id: 'morning:2026-12-16', kind: 'morning', status: 'ready', model: 'deepseek-flash', startedAt: '2026-12-15T23:30:00.000Z', callId: 'tr_1', traceId: 'pl_1',
  facts: { kind: 'morning', date: '2026-12-16', today: [], top: ['Draft intro', 'Call bank'], overdue: { count: 1, titles: ['Old report'] }, inbox: 2, goals },
  text: 'Start with "Draft intro".', checks: { ok: true, problems: [] } };
const WEEKLY = { id: 'weekly:2026-W51', kind: 'weekly', status: 'ready', model: 'qwen3.8-flash', startedAt: '2026-12-20T01:00:00.000Z', callId: 'tr_w',
  facts: { kind: 'weekly', week: '2026-W51', goals: [{ title: 'Thesis <1>', status: 'behind', pace: 'behind 2h', doneHoursThisWeek: 2, targetHoursThisWeek: 4, targetHoursNextWeek: 5 }], nextWeek: { blocks: 1, hours: 2, plan: [] } },
  text: 'A fair week.', checks: { ok: true, problems: [] },
  proposal: { summary: '1 block next week', status: 'proposed', errors: [], ops: [{ op: 'add', title: 'Write chapter 1', date: '2026-12-21', slot: 19, hours: 2, pursuitId: 'p1' }] } };

test('morning card: title, model and time, pace chips from the facts (escaped), top tasks, overdue and inbox, the text', () => {
  const html = briefsView({ briefs: [MORNING], running: {} });
  assert.match(html, /<section class="panel brief" data-brief="morning" data-status="ready">/);
  assert.match(html, /Morning brief/);
  assert.match(html, /deepseek-flash · \d\d:\d\d/);
  assert.match(html, /Thesis &lt;1&gt;[^]*<span class="tag bad" data-pace="behind">behind 2h<\/span>/);
  assert.match(html, /<span class="tag ok" data-pace="on_track">on track<\/span>/);
  assert.match(html, /Start with[^]*Draft intro[^]*Call bank/);
  assert.match(html, /Overdue: 1[^]*Inbox: 2/);
  assert.match(html, /<p class="brief-text">Start with &quot;Draft intro&quot;\.<\/p>/);
  assert.match(html, /data-action="brief-regen" data-kind="morning"/);
});

test('text that failed the checks is left out and the first problem is named; the facts still show', () => {
  const html = briefsView({ briefs: [{ ...MORNING, text: null, checks: { ok: false, problems: ['the number 7 is not in your data'] } }], running: {} });
  assert.doesNotMatch(html, /brief-text/);
  assert.match(html, /The written part was left out: the number 7 is not in your data\./);
  assert.match(html, /behind 2h/);
});

test('pending: a status line instead of the facts, and no regenerate while it runs', () => {
  const html = briefsView({ briefs: [{ id: MORNING.id, kind: 'morning', status: 'pending', startedAt: MORNING.startedAt }], running: { morning: true } });
  assert.match(html, /role="status">Writing your morning brief…/);
  assert.doesNotMatch(html, /brief-regen/);
});

test('weekly check-in: per goal done / target this week and next week target, and the proposal with Apply and Dismiss', () => {
  const html = briefsView({ briefs: [WEEKLY], running: {} });
  assert.match(html, /Sunday check-in/);
  assert.match(html, /2 \/ 4h this week · 5h next week/);
  assert.match(html, /<section class="proposal" data-proposal="weekly:2026-W51" data-status="proposed">/);
  assert.match(html, /Add “Write chapter 1” to/);
  assert.match(html, /data-action="brief-apply" data-brief="weekly:2026-W51"/);
  assert.match(html, /data-action="brief-dismiss"/);
  const applied = briefsView({ briefs: [{ ...WEEKLY, proposal: { ...WEEKLY.proposal, status: 'applied' } }], running: {} });
  assert.match(applied, /Applied[^]*data-action="brief-undo"/);
  assert.doesNotMatch(applied, /data-action="brief-regen" data-kind="weekly"/, 'an applied check-in is not regenerated (its undo would be lost)');
});

test('no briefs: nothing at all', () => {
  assert.equal(briefsView({ briefs: [], running: {} }), '');
});

test('N3: a pending card this tab is not running (a reload or a closed tab ended the run) offers Regenerate', () => {
  const html = briefsView({ briefs: [{ id: MORNING.id, kind: 'morning', status: 'pending', startedAt: MORNING.startedAt }], running: {} });
  assert.match(html, /data-action="brief-regen" data-kind="morning"/);
});

test('D1: on Monday, last week\'s check-in has no Regenerate (it would take this week\'s period); today\'s briefs keep it', () => {
  const weekly = { id: 'weekly:2026-W51', kind: 'weekly', status: 'ready', startedAt: MORNING.startedAt, text: 'Hi.', facts: null, proposal: { status: 'proposed', summary: '1 block, 1h', ops: [] } };
  const html = briefsView({ briefs: [{ ...MORNING, id: 'morning:2026-12-21' }, weekly], running: {}, today: '2026-12-21' });
  assert.match(html, /data-action="brief-regen" data-kind="morning"/);
  assert.doesNotMatch(html, /data-action="brief-regen" data-kind="weekly"/);
});

test('D7: an interrupted apply offers Apply and Undo, an interrupted undo offers Undo; while this tab runs it, a label only', () => {
  const rec = (status) => ({ id: 'weekly:2026-W51', kind: 'weekly', status: 'ready', startedAt: MORNING.startedAt, text: 'Hi.', facts: null, proposal: { status, summary: '1 block, 1h', ops: [] } });
  const html = (status, busy = {}) => briefsView({ briefs: [rec(status)], busy, today: '2026-12-20' });
  assert.match(html('applying'), /Apply was interrupted[\s\S]*data-action="brief-apply"[\s\S]*data-action="brief-undo"/);
  assert.match(html('undoing'), /Undo was interrupted[\s\S]*data-action="brief-undo"/);
  assert.doesNotMatch(html('undoing'), /brief-apply/);
  assert.doesNotMatch(html('applying', { 'weekly:2026-W51': true }), /brief-apply|brief-undo/);
  assert.match(html('applying', { 'weekly:2026-W51': true }), /Applying…/);
  assert.doesNotMatch(html('applying'), /brief-regen/);
});
