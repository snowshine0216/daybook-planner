// Plan view strings (T4 grade S1, S4, N1-N4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planView } from '../../js/views/plan.js';

const P = { id: 'p1', title: 'DDIA', kind: 'book', effortHours: 6, deadline: '2026-12-22', minSession: 1, maxSession: 2, resources: ['dataintensive.net'], prerequisites: [] };
const D = (id, extra = {}) => ({ draftId: id, kind: 'book', title: `T ${id}`, effortHours: 2, deadline: '2026-12-22', minSession: 1, maxSession: 2, resources: [], prerequisites: [], assumptions: '', ...extra });
const view = (extra) => planView({ pursuits: [P], items: [], intake: null, intakeModel: 'deepseek-flash', editingPursuit: null, arrangement: null, planModel: 'deepseek-flash', planCap: 3, intakeRound: 0, ...extra });

test('"Add a pursuit by hand" is offered even when pursuits exist (S4)', () => {
  assert.match(view(), /data-action="draft-add"/);
});

test('Understand asks to confirm while drafts are open (S1)', () => {
  assert.doesNotMatch(view(), /data-action="intake-run" data-confirm/);
  assert.match(view({ intake: { status: 'ready', drafts: [D('d1')], warnings: [] } }), /data-action="intake-run" data-confirm/);
});

test('warnings name their row, assumptions are shown, prerequisite labels skip unknown rows (N1-N3)', () => {
  const html = view({ intake: { status: 'ready', drafts: [D('d1', { assumptions: '20 pages an hour' }), D('d2', { prerequisites: ['d1', 'd9'] })],
    warnings: [{ index: 1, field: 'deadline', message: 'No deadline given.', draftId: 'd2' }, { index: null, field: 'resources', message: 'x.io is not on any row.', draftId: null }] } });
  assert.match(html, /Row 2 \(T d2\): No deadline given\./);
  assert.match(html, /x\.io is not on any row\./);
  assert.match(html, /20 pages an hour/);
  assert.match(html, /after T d1</);
  assert.doesNotMatch(html, /d9/);
});

test('the goals box gets a fresh id after each save, and a draft named like an existing pursuit is flagged (N4)', () => {
  assert.match(view({ intakeRound: 2 }), /id="intake-text-2"/);
  assert.match(view({ intake: { status: 'ready', drafts: [D('d1', { title: 'ddia' })], warnings: [] } }), /already a pursuit/);
});

test('bare-domain links render as https links but show the text as written', () => {
  assert.match(view(), /href="https:\/\/dataintensive\.net"[^>]*>dataintensive\.net</);
});

test('the regenerate confirm says what it replaces; links are a wrapping text area (T4 re-grade N-e, N8)', () => {
  const html = view({ intake: { status: 'ready', drafts: [D('d1', { resources: ['https://a.com/x', 'b.io'] })], warnings: [] } });
  assert.match(html, /data-confirm="Replace the rows below\?"/);
  assert.match(html, /<textarea id="dr-d1-resources"[^>]*>https:\/\/a\.com\/x\nb\.io<\/textarea>/);
});

test('a check that was green before my edits is marked "from your edit" when it turns red (T6)', async () => {
  const { planWeekPanel } = await import('../../js/views/plan-week.js');
  const F = await import('../lib/schedule.fixtures.mjs');
  const { validateSchedule } = await import('../../js/lib/schedule.js');
  const proposal = { blocks: [...F.GOOD_A.blocks, { pursuitId: 'p1', date: '2026-12-16', slot: 21, hours: 1 }], unscheduled: [] };
  const a = (extra) => ({ status: 'ready', mode: 'move', model: 'm', input: F.CASE_A, baseline: [], free: { byDay: {}, overrides: {}, edits: {} },
    result: { source: 'llm', calls: [], proposal, violations: validateSchedule(F.CASE_A, proposal, []) }, ...extra });
  assert.match(planWeekPanel({ arrangement: a({ edited: true }), planModel: 'm', planCap: 3, today: '2026-12-16', nowHour: 6 }), /class="bad yours" data-check="cap"/);
  assert.match(planWeekPanel({ arrangement: a({ edited: true, baseline: ['cap'] }), planModel: 'm', planCap: 3, today: '2026-12-16', nowHour: 6 }), /class="bad" data-check="cap"/);
});

test('imported pursuits without optional resources can be listed and edited', () => {
  const pursuits = [{ id: 'a', title: 'Foundation', effortHours: 1, prerequisites: [] }];
  assert.match(view({ pursuits }), /Foundation/);
  assert.match(view({ pursuits, editingPursuit: 'a' }), /pursuit-save/);
});
