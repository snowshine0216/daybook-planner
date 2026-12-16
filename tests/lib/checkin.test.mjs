// Sunday check-in (T14): next week's blocks from the week targets, as proposal ops the user applies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextWeekOps } from '../../js/lib/checkin.js';
import { validateProposal } from '../../js/lib/proposals.js';

const SUN = '2026-12-20';
const CTX = { today: SUN, nowHour: 9, availability: { weekday: [[7, 8], [19, 22]], weekend: [[9, 12], [14, 18]] }, overrides: {}, dailyCapHours: 3 };
const P1 = { id: 'p1', goalId: 'g1', title: 'Write chapter 1', effortHours: 12, deadline: '2027-01-31', minSession: 1, maxSession: 2, prerequisites: [], status: 'active' };
const data = (items = [], targets = [{ weekKey: '2026-W52', pursuitId: 'p1', hours: 5 }]) => ({ goals: [], pursuits: [P1], weekTargets: targets, items });
const sumHours = (ops) => ops.reduce((a, o) => a + o.hours, 0);

test('next week gets add ops for its target hours, inside Mon–Sun of next week, linked to the pursuit', () => {
  const ops = nextWeekOps(data(), CTX);
  assert.equal(sumHours(ops), 5);
  assert.ok(ops.every((o) => o.op === 'add' && o.pursuitId === 'p1' && o.title === 'Write chapter 1' && o.date >= '2026-12-21' && o.date <= '2026-12-27'), JSON.stringify(ops));
  assert.equal(validateProposal({ ops }, data(), { today: SUN, nowHour: 9 }).ok, true);
});

test('hours already placed next week are not proposed again', () => {
  const placed = { id: 'x', title: 'Write chapter 1', date: '2026-12-22', slot: 19, hours: 2, status: 'open', pursuitId: 'p1', defers: [] };
  const ops = nextWeekOps(data([placed]), CTX);
  assert.equal(sumHours(ops), 3);
  assert.equal(validateProposal({ ops }, data([placed]), { today: SUN, nowHour: 9 }).ok, true);
});

test('no target and nothing due next week: no ops', () => {
  assert.deepEqual(nextWeekOps({ ...data([], []), pursuits: [] }, CTX), []);
});
