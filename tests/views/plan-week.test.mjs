// "Next 7 days" panel wording (T5 grade S2, S3, S7, B2, N5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planWeekPanel } from '../../js/views/plan-week.js';
import * as F from '../lib/schedule.fixtures.mjs';

const a = (result, extra = {}) => ({ status: 'ready', mode: 'move', model: 'qwen3.8-flash', input: F.CASE_A, baseline: [], free: { edits: {} },
  result: { source: 'llm', calls: [], proposal: F.GOOD_A, violations: [], ...result }, ...extra });
const html = (arrangement) => planWeekPanel({ arrangement, planModel: 'm', planCap: 3, today: '2026-12-16', nowHour: 6 });

test('the fallback line says whether the model never answered or broke the rules (S7)', () => {
  assert.match(html(a({ source: 'fallback', reason: 'no_answer', calls: [{ ok: false, status: 'timeout', ms: 60000 }] })), /the model did not answer \(timeout\)/);
  assert.match(html(a({ source: 'fallback', reason: 'broke_rules', calls: [{ ok: true, status: 'ok', ms: 900 }] })), /the model’s plan broke the rules/);
});

test('overdue pursuits and hours left for later weeks are stated (S3, S2)', () => {
  const input = { ...F.CASE_A, pursuits: [{ ...F.CASE_A.pursuits[0], laterHours: 30, deadline: '2027-02-28' }, F.CASE_A.pursuits[1]] };
  const out = html(a({}, { input, overdue: [{ id: 'x', title: 'Overdue book', deadline: '2026-12-12', remaining: 5 }] }));
  assert.match(out, /Overdue book.*due 2026-12-12.*not planned/);
  assert.match(out, /DDIA ch\.1-3: 30h left for later weeks \(due 2027-02-28\)/);
});

test('while accepting, the accept button is disabled (B2); the wait text says a slow model can take up to 2 minutes (N5)', () => {
  assert.match(html(a({}, { status: 'accepting' })), /data-action="arrange-accept" disabled/);
  assert.match(html({ status: 'running', model: 'm' }), /up to 2 min/);
});

test('T5 NN5: check texts name pursuits by title, not internal id', () => {
  const violations = [{ code: 'overlap', message: 'p1 2026-12-17 19:00+2h overlaps busy event', block: F.GOOD_A.blocks[0] }];
  const out = html(a({ violations }));
  assert.doesNotMatch(out, /\bp1 2026-12-17/);
});

test('T6 re-grade nit: an id followed by a colon is named too', () => {
  const violations = [{ code: 'overscheduled', message: 'p1: 8h placed > 4h needed', pursuitId: 'p1' }];
  assert.doesNotMatch(html(a({ violations })), /\bp1:/);
});

test('T5 NN1: a check turned red by a change to the week (not an edit) says so', () => {
  const violations = [{ code: 'overlap', message: 'x overlaps busy', block: F.GOOD_A.blocks[0] }];
  const out = html(a({ violations }, { weekChanged: ['busy'] }));
  assert.match(out, /data-check="busy">✗[^<]*<small class="muted">\(your week changed\)<\/small>/);
  assert.doesNotMatch(out, /data-check="busy">[^]*?from your edit[^]*?<\/li>/);
});

test('T7 re-grade NEW-3: the cap box always shows the saved cap (no draft restore over a late load)', () => {
  const html = planWeekPanel({ arrangement: null, planModel: 'm', planCap: 6, today: '2026-12-16', nowHour: 6 });
  assert.match(html, /id="plan-cap"[^>]*value="6"/);
  assert.doesNotMatch(html, /id="plan-cap"[^>]*data-keep/);
});
