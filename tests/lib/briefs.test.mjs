// Proactive briefs (T14): once-per-period guard and the facts a brief is written from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, briefId, dueBriefs, briefsFor, pendingBrief, proactiveOf, isTaken, briefRefusal, isLocked } from '../../js/lib/briefs.js';
import { briefFacts } from '../../js/lib/brief-facts.js';

const WED = '2026-12-16';
const SUN = '2026-12-20';
const at = (today, nowHour, minutes = 0) => ({ today, nowHour, nowMs: Date.parse(`${today}T${String(nowHour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00+08:00`) });
const rec = (kind, today, status = 'ready', startedAt = `${today}T06:00:00+08:00`) => ({ id: briefId(kind, today), kind, status, startedAt });

test('ids: one per day for morning and evening, one per ISO week for the Sunday check-in', () => {
  assert.deepEqual(KINDS, ['morning', 'evening', 'weekly']);
  assert.equal(briefId('morning', WED), 'morning:2026-12-16');
  assert.equal(briefId('evening', WED), 'evening:2026-12-16');
  assert.equal(briefId('weekly', SUN), 'weekly:2026-W51');
});

test('morning is due from 06:00 until the evening brief takes over at 21:00; weekly only on Sunday', () => {
  assert.deepEqual(dueBriefs([], at(WED, 5)), []);
  assert.deepEqual(dueBriefs([], at(WED, 6)), ['morning']);
  assert.deepEqual(dueBriefs([], at(WED, 20)), ['morning']);
  assert.deepEqual(dueBriefs([], at(WED, 21)), ['evening']);
  assert.deepEqual(dueBriefs([], at(SUN, 9)), ['morning', 'weekly']);
  assert.deepEqual(dueBriefs([], at(SUN, 22)), ['evening', 'weekly']);
});

test('once per period: a ready, error or fresh pending record means not due; a pending one older than 3 minutes is due again', () => {
  assert.deepEqual(dueBriefs([rec('morning', WED)], at(WED, 9)), []);
  assert.deepEqual(dueBriefs([rec('morning', WED, 'error')], at(WED, 9)), []);
  assert.deepEqual(dueBriefs([rec('morning', WED, 'pending', `${WED}T09:00:00+08:00`)], at(WED, 9, 2)), []);
  assert.deepEqual(dueBriefs([rec('morning', WED, 'pending', `${WED}T09:00:00+08:00`)], at(WED, 9, 4)), ['morning']);
  assert.deepEqual(dueBriefs([rec('morning', '2026-12-15')], at(WED, 9)), ['morning']);
});

test('a kind switched off is never due', () => {
  assert.deepEqual(dueBriefs([], at(SUN, 9), { weekly: false }), ['morning']);
});

test("briefsFor: today's morning and evening, and this week's check-in, in that order", () => {
  const list = [rec('evening', WED), rec('morning', '2026-12-15'), rec('weekly', '2026-12-13'), rec('morning', WED), rec('weekly', SUN)];
  assert.deepEqual(briefsFor(list, WED).map((b) => b.id), ['morning:2026-12-16', 'evening:2026-12-16', 'weekly:2026-W51']);
});

test('pendingBrief marks the period as taken before the LLM call', () => {
  assert.deepEqual(pendingBrief('morning', WED, '2026-12-16T01:00:00.000Z', 'deepseek-flash'),
    { id: 'morning:2026-12-16', kind: 'morning', period: '2026-12-16', status: 'pending', model: 'deepseek-flash', startedAt: '2026-12-16T01:00:00.000Z', updatedAt: '2026-12-16T01:00:00.000Z' });
});

// ---- facts ----
const CTX = { today: WED, nowHour: 9, availability: { weekday: [[7, 8], [19, 22]], weekend: [[9, 12], [14, 18]] }, overrides: {}, dailyCapHours: 3, committed: [] };
const item = (id, fields) => ({ id, title: `task ${id}`, date: WED, slot: 9, hours: 1, status: 'open', defers: [], ...fields });
const DATA = {
  goals: [{ id: 'g1', kind: 'outcome', title: 'Thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6 }],
  milestones: [{ id: 'm1', goalId: 'g1', month: '2026-12', effortHours: 20 }],
  pursuits: [{ id: 'p1', goalId: 'g1', milestoneId: 'm1', title: 'Write chapter 1', effortHours: 12, status: 'active' }],
  weekTargets: [{ weekKey: '2026-W50', pursuitId: 'p1', hours: 4 }, { weekKey: '2026-W51', pursuitId: 'p1', hours: 3 }, { weekKey: '2026-W52', pursuitId: 'p1', hours: 5 }],
  items: [
    item('a', { title: 'Draft intro', slot: 19, hours: 2, pursuitId: 'p1' }),
    item('b', { title: 'Groceries', slot: 18 }),
    item('c', { title: 'Standup', slot: 8, status: 'done' }),
    item('d', { title: 'Old report', date: '2026-12-10', slot: 10 }),
    item('e', { title: 'Book dentist', date: null, slot: null }),
    item('f', { title: 'Call bank', slot: 12 }),
    item('g', { title: 'Read paper', slot: 7, status: 'done', pursuitId: 'p1', date: '2026-12-08', hours: 2 }),
    item('h', { title: 'Moved run', date: '2026-12-17', slot: 7, defers: [{ fromDate: WED, reason: 'rain' }] }),
  ],
  notes: [{ id: 'n1', date: WED, text: 'private thought' }, { id: 'n2', date: '2026-12-15', text: 'older' }],
};

test("morning facts: today's blocks by hour, top 3 open, overdue, inbox and each goal's pace, from code", () => {
  const f = briefFacts('morning', DATA, CTX);
  assert.equal(f.kind, 'morning');
  assert.equal(f.date, WED);
  assert.deepEqual(f.today.map((b) => [b.title, b.time, b.status]), [['Standup', '08:00', 'done'], ['Call bank', '12:00', 'open'], ['Groceries', '18:00', 'open'], ['Draft intro', '19:00–21:00', 'open']]);
  assert.equal(f.today.at(-1).goal, 'Thesis');
  assert.deepEqual(f.top, ['Call bank', 'Groceries', 'Draft intro']);
  assert.deepEqual(f.overdue, { count: 1, titles: ['Old report'] });
  assert.equal(f.inbox, 1);
  assert.deepEqual(f.goals.map((g) => [g.title, g.status, g.pace]), [['Thesis', 'behind', 'behind 3h']]);
});

test('evening facts: done today with hours, still open, deferred from today with reasons, note count only (never note text)', () => {
  const f = briefFacts('evening', DATA, { ...CTX, nowHour: 21 });
  assert.deepEqual(f.done, [{ title: 'Standup', hours: 1 }]);
  assert.equal(f.doneHours, 1);
  assert.deepEqual(f.open.map((b) => b.title), ['Call bank', 'Groceries', 'Draft intro']);
  assert.deepEqual(f.deferred, [{ title: 'Moved run', reason: 'rain' }]);
  assert.equal(f.notesToday, 1);
  assert.doesNotMatch(JSON.stringify(f), /private thought/);
});

test('weekly facts: per goal pace, done this week vs its target, next week target, and the proposal size', () => {
  const ops = [{ op: 'add', title: 'Write chapter 1', date: '2026-12-21', slot: 19, hours: 2 }, { op: 'add', title: 'Write chapter 1', date: '2026-12-26', slot: 9, hours: 3 }];
  const f = briefFacts('weekly', DATA, { ...CTX, today: SUN }, ops);
  assert.equal(f.week, '2026-W51');
  assert.deepEqual(f.goals.map(({ title, doneHoursThisWeek, targetHoursThisWeek, targetHoursNextWeek }) => ({ title, doneHoursThisWeek, targetHoursThisWeek, targetHoursNextWeek })),
    [{ title: 'Thesis', doneHoursThisWeek: 0, targetHoursThisWeek: 3, targetHoursNextWeek: 5 }]);
  assert.deepEqual(f.nextWeek, { blocks: 2, hours: 5, plan: [{ title: 'Write chapter 1', date: '2026-12-21', time: '19:00–21:00', hours: 2 }, { title: 'Write chapter 1', date: '2026-12-26', time: '09:00–12:00', hours: 3 }] });
});

test('facts never change their input', () => {
  const before = JSON.stringify(DATA);
  KINDS.forEach((k) => briefFacts(k, DATA, CTX, []));
  assert.equal(JSON.stringify(DATA), before);
});

test('proactive switches: missing record or field = on; false turns that kind off', () => {
  assert.deepEqual(proactiveOf([]), { morning: true, evening: true, weekly: true });
  assert.deepEqual(proactiveOf([{ id: 'proactive', evening: false }]), { morning: true, evening: false, weekly: true });
  assert.equal(pendingBrief('morning', WED, 'now', 'm', { kind: 'morning' }).facts.kind, 'morning');
});

// T14 grade M3 / N8: untimed tasks count; a task finished today (doneAt) counts even if its date is older; "start with" skips past hours.
const DAY = { ...DATA, items: [
  item('t1', { title: 'Standup', slot: 9, status: 'done' }), item('u1', { title: 'Pay rent', slot: null, status: 'done' }),
  item('u2', { title: 'Email Ana', slot: null }), item('t2', { title: 'Call bank', slot: 12 }), item('t3', { title: 'Gym', slot: 18 }),
  item('o1', { title: 'Old report', date: '2026-12-10', slot: 10, status: 'done', doneAt: '2026-12-16T04:00:00.000Z' }),
] };
test('M3: the evening summary counts untimed tasks and tasks finished today from an earlier date', () => {
  const f = briefFacts('evening', DAY, { ...CTX, nowHour: 21 });
  assert.deepEqual(f.done.map((d) => d.title).sort(), ['Old report', 'Pay rent', 'Standup']);
  assert.equal(f.doneHours, 3);
  assert.deepEqual(f.open.map((b) => [b.title, b.time]), [['Call bank', '12:00'], ['Gym', '18:00'], ['Email Ana', 'any time']]);
});
test('N8: the morning list holds untimed tasks too, and "start with" skips hours already past', () => {
  const f = briefFacts('morning', DAY, { ...CTX, nowHour: 14 });
  assert.ok(f.today.some((b) => b.title === 'Email Ana' && b.time === 'any time'));
  assert.deepEqual(f.top, ['Gym', 'Email Ana']);
});
test('N2: on Monday the Day view still shows last week\'s check-in while its proposal waits', () => {
  const w = { ...rec('weekly', SUN), proposal: { status: 'proposed' } };
  assert.deepEqual(briefsFor([w], '2026-12-21').map((b) => b.id), ['weekly:2026-W51']);
  // D10 (T14 third grade): it stays on Monday until undone or dismissed, so Undo, an interrupted apply or the reasons stay reachable.
  ['applied', 'applying', 'undoing', 'invalid'].forEach((status) => assert.deepEqual(briefsFor([{ ...w, proposal: { status } }], '2026-12-21').map((b) => b.id), ['weekly:2026-W51'], status));
  ['undone', 'dismissed'].forEach((status) => assert.deepEqual(briefsFor([{ ...w, proposal: { status } }], '2026-12-21'), [], status));
  assert.deepEqual(briefsFor([w], '2026-12-22'), []);
  // D15 (fourth grade): an interrupted apply / undo stays visible all the next week, so its Apply / Undo stay reachable.
  ['applying', 'undoing'].forEach((status) => assert.deepEqual(briefsFor([{ ...w, proposal: { status } }], '2026-12-24').map((b) => b.id), ['weekly:2026-W51'], status));
  assert.deepEqual(briefsFor([{ ...w, proposal: { status: 'applied' } }], '2026-12-24'), []);
});
test('isTaken: the guard the app and the CLI share', () => {
  assert.equal(isTaken(undefined, 0), false);
  assert.equal(isTaken(rec('morning', WED), 0), true);
  assert.equal(isTaken(rec('morning', WED, 'pending', '2026-12-16T00:00:00Z'), Date.parse('2026-12-16T00:04:00Z')), false);
});

// T14 grade N1/N6: `npm run brief` applies the same rules as the app unless --force.
test('briefRefusal: taken, switched off, or outside its hours (the check-in only on Sundays); null when it may run', () => {
  const at = (today, nowHour) => ({ today, nowHour, nowMs: Date.parse(`${today}T0${Math.min(nowHour, 9)}:00:00+08:00`) });
  assert.equal(briefRefusal('weekly', [], at('2026-12-20', 9), []), null);
  assert.match(briefRefusal('weekly', [], at('2026-12-16', 9), []), /runs on Sundays from 06:00/);
  assert.match(briefRefusal('morning', [], at('2026-12-16', 5), []), /runs from 06:00 to 21:00/);
  assert.match(briefRefusal('evening', [], at('2026-12-16', 9), []), /runs from 21:00/);
  assert.match(briefRefusal('morning', [], at('2026-12-16', 9), [{ id: 'proactive', morning: false }]), /switched off in Settings/);
  const ready = { id: 'morning:2026-12-16', status: 'ready', startedAt: '2026-12-16T00:00:00.000Z' };
  assert.match(briefRefusal('morning', [ready], at('2026-12-16', 9), []), /already written \(ready\)/);
});

test('isLocked (T14 re-grade D5): a check-in whose proposal is applied (or mid apply / undo) is never rewritten, even with --force', () => {
  assert.equal(isLocked({ proposal: { status: 'applied' } }), true);
  assert.equal(isLocked({ proposal: { status: 'applying' } }), true);
  assert.equal(isLocked({ proposal: { status: 'undone' } }), false);
  assert.equal(isLocked({ status: 'ready' }), false);
  assert.equal(isLocked(undefined), false);
});
