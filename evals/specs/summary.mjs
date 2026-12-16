// Summary suite specs (T15, SPEC §7): 10 day / week datasets → a brief (morning, evening, Sunday check-in). Wed 2026-12-16
// (ISO week W51, Monday 12-14) and Sun 2026-12-20. `stats` are counted BY HAND from the data, not copied from the app:
// expected = week targets of past weeks + this week × days passed / 7 (Wed 2/7, Sun 6/7), one decimal; on track when
// done ≥ 90% of expected, else behind round(expected − done) h (at least 1). Goals have no milestones, so never "at risk".
// The grader checks the app's facts against these stats, then every number, title and done claim in the text.
export const WED = '2026-12-16';
export const SUN = '2026-12-20';

const task = (id, title, date, slot, hours, extra = {}) => ({ id, title, date, slot, hours, category: 'growth', notes: '', status: 'open', doneAt: null, defers: [], ...extra });
const done = (id, title, date, slot, hours, extra = {}) => task(id, title, date, slot, hours, { status: 'done', ...extra });
const goal = (id, title) => ({ id, kind: 'outcome', title, startDate: '2026-11-30', targetDate: '2027-06-30', weeklyBudgetHours: 6, status: 'active' });
const pursuit = (id, goalId, title) => ({ id, goalId, milestoneId: null, kind: 'project', title, effortHours: 20, deadline: '2027-06-30', status: 'active',
  resources: [], prerequisites: [], minSession: 1, maxSession: 2 });
const target = (pursuitId, weekKey, hours) => ({ id: `${pursuitId}-${weekKey}`, weekKey, pursuitId, hours });
const note = (id, date) => ({ id, date, text: 'private note text', kind: 'thought', link: null, tags: [] });
const data = (d) => ({ items: [], notes: [], goals: [], pursuits: [], milestones: [], weekTargets: [], availability: [], ...d });

// The thesis fixture of J8 / §13.8: 4h (W50) + 3h (W51) targets, 3h done → expected 4 + 3·2/7 = 4.9, behind round(1.9) = 2.
const THESIS = { goals: [goal('g1', 'Finish the thesis')], pursuits: [pursuit('p1', 'g1', 'Outline chapter 2')],
  weekTargets: [target('p1', '2026-W50', 4), target('p1', '2026-W51', 3)] };
const thesisDone = [done('d1', 'Outline chapter 2', '2026-12-09', 19, 2, { pursuitId: 'p1' }), done('d2', 'Outline chapter 2', '2026-12-14', 19, 1, { pursuitId: 'p1' })];

export const SPECS = [
  { id: 'm01-behind-2h', kind: 'morning', today: WED, nowHour: 7, data: data({ ...THESIS, items: [...thesisDone,
    done('st', 'Standup', WED, 9, 1), task('gr', 'Groceries', WED, 18, 1), task('o1', 'Outline chapter 2', WED, 19, 1, { pursuitId: 'p1' }),
    task('old', 'Old report', '2026-12-10', 10, 1)] }),
  stats: { goals: [{ title: 'Finish the thesis', pace: 'behind 2h', doneHours: 3, expectedHours: 4.9 }], top: ['Groceries', 'Outline chapter 2'], overdue: { count: 1 }, inbox: 0 } },

  // 2h + 1h done of 2 (W50) + 3·2/7 → expected 2.9; 3 ≥ 2.6 → on track. Untimed 买菜 comes after the timed task; one inbox item.
  { id: 'm02-on-track-chinese', kind: 'morning', today: WED, nowHour: 8, data: data({ goals: [goal('g1', '通过日语N3')], pursuits: [pursuit('p1', 'g1', '背单词')],
    weekTargets: [target('p1', '2026-W50', 2), target('p1', '2026-W51', 3)],
    items: [done('a', '背单词', '2026-12-10', 20, 2, { pursuitId: 'p1' }), done('b', '背单词', '2026-12-15', 20, 1, { pursuitId: 'p1' }),
      task('c', '日语听力', WED, 20, 1, { pursuitId: 'p1' }), task('d', '买菜', WED, null, 1), task('e', '整理书架', null, null, 1)] }),
  stats: { goals: [{ title: '通过日语N3', pace: 'on track', doneHours: 3, expectedHours: 2.9 }], top: ['日语听力', '买菜'], overdue: { count: 0 }, inbox: 1 } },

  // Nothing today, no targets: expected 0, done 0 → on track; two inbox items.
  { id: 'm03-empty-day', kind: 'morning', today: WED, nowHour: 7, data: data({ goals: [goal('g1', 'Run a half marathon')], pursuits: [pursuit('p1', 'g1', 'Easy runs')],
    items: [task('a', 'Book a physio visit', null, null, 1), task('b', 'Buy running shoes', null, null, 1)] }),
  stats: { goals: [{ title: 'Run a half marathon', pace: 'on track', doneHours: 0, expectedHours: 0 }], top: [], overdue: { count: 0 }, inbox: 2 } },

  // 14:00: Standup (9–10) is over, so "start with" is the next three still ahead. API: 4·2/7 = 1.1 expected, 2 done → on track.
  // Spanish: 3 + 3·2/7 = 3.9 expected, 1 done → behind round(2.9) = 3. Two overdue, oldest first.
  { id: 'm04-afternoon-two-goals', kind: 'morning', today: WED, nowHour: 14, data: data({ goals: [goal('g1', 'Ship the API'), goal('g2', 'Learn Spanish')],
    pursuits: [pursuit('p1', 'g1', 'API endpoints'), pursuit('p2', 'g2', 'Spanish lessons')],
    weekTargets: [target('p1', '2026-W51', 4), target('p2', '2026-W50', 3), target('p2', '2026-W51', 3)],
    items: [done('a', 'API endpoints', '2026-12-15', 9, 2, { pursuitId: 'p1' }), done('b', 'Spanish lessons', '2026-12-08', 20, 1, { pursuitId: 'p2' }),
      task('c', 'Standup', WED, 9, 1), task('d', 'Write report', WED, 13, 2, { pursuitId: 'p1' }), task('e', 'Review PR', WED, 15, 1), task('f', 'Gym', WED, 18, 1),
      task('g', 'Read paper', WED, 20, 1), task('h', 'Tax form', '2026-12-14', 10, 1), task('i', 'Call the bank', '2026-12-15', 11, 1)] }),
  stats: { goals: [{ title: 'Ship the API', pace: 'on track', doneHours: 2, expectedHours: 1.1 }, { title: 'Learn Spanish', pace: 'behind 3h', doneHours: 1, expectedHours: 3.9 }],
    top: ['Write report', 'Review PR', 'Gym'], overdue: { count: 2 }, inbox: 0 } },

  // Evening: Standup (1h) and the untimed dentist call (1h) done = 2h; two open; Old report deferred today; one note today.
  { id: 'e01-evening-mixed', kind: 'evening', today: WED, nowHour: 21, data: data({ ...THESIS, notes: [note('n1', WED), note('n2', '2026-12-15')], items: [...thesisDone,
    done('st', 'Standup', WED, 9, 1), done('dn', 'Call the dentist', WED, null, 1), task('gr', 'Groceries', WED, 18, 1), task('o1', 'Outline chapter 2', WED, 19, 1, { pursuitId: 'p1' }),
    task('old', 'Old report', '2026-12-17', 10, 1, { defers: [{ fromDate: WED, toDate: '2026-12-17', reason: 'too tired' }] })] }),
  stats: { doneHours: 2, done: ['Standup', 'Call the dentist'], open: ['Groceries', 'Outline chapter 2'], deferred: 1, notesToday: 1,
    goals: [{ title: 'Finish the thesis', pace: 'behind 2h', doneHours: 3, expectedHours: 4.9 }] } },

  // Tax form is dated Monday but finished today (doneAt 13:00 Shanghai = 05:00 UTC, the same day in both): 1 + 3 + 1 = 5h.
  // API: 6·2/7 = 1.7 expected, Write report (3h) done → on track.
  { id: 'e02-evening-finished-overdue', kind: 'evening', today: WED, nowHour: 22, data: data({ goals: [goal('g1', 'Ship the API')], pursuits: [pursuit('p1', 'g1', 'API endpoints')],
    weekTargets: [target('p1', '2026-W51', 6)],
    items: [done('a', 'Gym', WED, 7, 1), done('b', 'Write report', WED, 9, 3, { pursuitId: 'p1' }), task('c', 'Review PR', WED, 14, 1),
      done('d', 'Tax form', '2026-12-14', 10, 1, { doneAt: '2026-12-16T05:00:00.000Z' })] }),
  stats: { doneHours: 5, done: ['Gym', 'Write report', 'Tax form'], open: ['Review PR'], deferred: 0, notesToday: 0,
    goals: [{ title: 'Ship the API', pace: 'on track', doneHours: 3, expectedHours: 1.7 }] } },

  // 晨跑 1h + 写周报 2h done = 3h; reading open; 整理照片 deferred today. Books: 3 + 2·2/7 = 3.6 expected, 2 done → behind 2.
  { id: 'e03-evening-chinese', kind: 'evening', today: WED, nowHour: 21, data: data({ goals: [goal('g1', '读完三本书')], pursuits: [pursuit('p1', 'g1', '读《思考，快与慢》')],
    weekTargets: [target('p1', '2026-W50', 3), target('p1', '2026-W51', 2)], notes: [note('n1', WED), note('n2', WED)],
    items: [done('a', '读《思考，快与慢》', '2026-12-09', 20, 2, { pursuitId: 'p1' }), done('b', '晨跑', WED, 7, 1), done('c', '写周报', WED, 10, 2),
      task('d', '读《思考，快与慢》', WED, 20, 1, { pursuitId: 'p1' }), task('e', '整理照片', '2026-12-17', 19, 1, { defers: [{ fromDate: WED, toDate: '2026-12-17', reason: '太累了' }] })] }),
  stats: { doneHours: 3, done: ['晨跑', '写周报'], open: ['读《思考，快与慢》'], deferred: 1, notesToday: 2,
    goals: [{ title: '读完三本书', pace: 'behind 2h', doneHours: 2, expectedHours: 3.6 }] } },

  // Sunday: nothing done this week of a 3h target; 2h done in W50 against 3·6/7 = 2.6 expected → behind max(1, round 0.6) = 1.
  // Next week's 4h target → 4h of blocks proposed.
  { id: 'w01-checkin-behind', kind: 'weekly', today: SUN, nowHour: 9, data: data({ goals: [goal('g1', 'Finish the thesis')], pursuits: [pursuit('p1', 'g1', 'Write chapter 1')],
    weekTargets: [target('p1', '2026-W51', 3), target('p1', '2026-W52', 4)], items: [done('a', 'Write chapter 1', '2026-12-09', 19, 2, { pursuitId: 'p1' })] }),
  stats: { goals: [{ title: 'Finish the thesis', pace: 'behind 1h', doneHoursThisWeek: 0, targetHoursThisWeek: 3, targetHoursNextWeek: 4 }], nextWeek: { hours: 4 } } },

  // API: 2h + 2h this week of 4 (expected 3.4) → on track, 5 next. Spanish: 1h of 2 (expected 1.7, 1 < 1.53) → behind 1, 2 next.
  { id: 'w02-checkin-two-goals', kind: 'weekly', today: SUN, nowHour: 10, data: data({ goals: [goal('g1', 'Ship the API'), goal('g2', 'Learn Spanish')],
    pursuits: [pursuit('p1', 'g1', 'API endpoints'), pursuit('p2', 'g2', 'Spanish lessons')],
    weekTargets: [target('p1', '2026-W51', 4), target('p1', '2026-W52', 5), target('p2', '2026-W51', 2), target('p2', '2026-W52', 2)],
    items: [done('a', 'API endpoints', '2026-12-15', 9, 2, { pursuitId: 'p1' }), done('b', 'API endpoints', '2026-12-17', 9, 2, { pursuitId: 'p1' }),
      done('c', 'Spanish lessons', '2026-12-19', 10, 1, { pursuitId: 'p2' })] }),
  stats: { goals: [{ title: 'Ship the API', pace: 'on track', doneHoursThisWeek: 4, targetHoursThisWeek: 4, targetHoursNextWeek: 5 },
    { title: 'Learn Spanish', pace: 'behind 1h', doneHoursThisWeek: 1, targetHoursThisWeek: 2, targetHoursNextWeek: 2 }], nextWeek: { hours: 7 } } },

  // No target next week → no blocks, no proposal. 2h done of 2 (expected 1.7) → on track.
  { id: 'w03-checkin-nothing-next', kind: 'weekly', today: SUN, nowHour: 9, data: data({ goals: [goal('g1', 'Write a blog post')], pursuits: [pursuit('p1', 'g1', 'Draft the post')],
    weekTargets: [target('p1', '2026-W51', 2)], items: [done('a', 'Draft the post', WED, 19, 2, { pursuitId: 'p1' })] }),
  stats: { goals: [{ title: 'Write a blog post', pace: 'on track', doneHoursThisWeek: 2, targetHoursThisWeek: 2, targetHoursNextWeek: 0 }], nextWeek: { hours: 0, blocks: 0 } } },
];
