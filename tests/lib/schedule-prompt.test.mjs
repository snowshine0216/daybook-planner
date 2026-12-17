import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScheduleMessages, buildRepairMessages, parseProposal, SCHEDULE_VERSION } from '../../js/lib/schedule-prompt.js';
import * as F from './schedule.fixtures.mjs';

test('the propose prompt states every hard rule and carries the input as JSON', () => {
  const [sys, user] = buildScheduleMessages(F.CASE_A);
  ['whole hours', 'busy', 'dailyCapHours', 'minSession', 'deadline', 'unscheduled', 'JSON'].forEach((w) => assert.ok(sys.content.includes(w), w));
  assert.deepEqual(JSON.parse(user.content), F.CASE_A);
  assert.match(SCHEDULE_VERSION, /^schedule@\d+$/);
});

test('pins are listed as fixed blocks the model must copy', () => {
  const [sys, user] = buildScheduleMessages({ ...F.CASE_A, pins: [F.PIN_OK] });
  assert.match(sys.content, /pins/);
  assert.deepEqual(JSON.parse(user.content).pins, [F.PIN_OK]);
});

test('the repair prompt shows the previous answer and every violation message', () => {
  const v = [{ code: 'daily_cap', message: '2026-12-17: 3h > 2h cap' }, { code: 'overlap', message: 'p1 overlaps busy "Dinner"' }];
  const msgs = buildRepairMessages(F.CASE_D, F.BAD_QWEN_D, v);
  assert.equal(msgs.length, 4);
  assert.deepEqual(JSON.parse(msgs[2].content), F.BAD_QWEN_D);
  assert.ok(msgs[3].content.includes('2026-12-17: 3h > 2h cap') && msgs[3].content.includes('overlaps busy'));
});

test('parseProposal keeps blocks and unscheduled, drops extra fields, and rejects non-objects', () => {
  const p = parseProposal({ blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2, title: 'x', extra: 1 }], unscheduled: [{ pursuitId: 'p2', hours: 1, reason: 'r' }], notes: 'n' });
  assert.deepEqual(p, { blocks: [{ pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2 }], unscheduled: [{ pursuitId: 'p2', hours: 1, reason: 'r' }], notes: 'n' });
  assert.equal(parseProposal(null), null);
  assert.equal(parseProposal({ blocks: 'x' }), null);
  assert.deepEqual(parseProposal({ blocks: [] }), { blocks: [], unscheduled: [], notes: '' });
});
