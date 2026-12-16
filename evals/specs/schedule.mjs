// Schedule suite specs (T10, SPEC §7): 24 week-planning inputs. make-cases.mjs expands each into the exact scheduler input
// the app would send (buildScheduleInput) and stores whether the rule-based scheduler can place everything (gold: feasible).
// Today is Wed 2026-12-16. Default free time: weekdays 7-8 + 19-22, weekends 9-12 + 14-18, cap 3h/day → 21h in 7 days.
export const TODAY = '2026-12-16';
const P = (id, title, effortHours, deadline, extra = {}) => ({ id, title, kind: 'other', status: 'active', effortHours, deadline, minSession: 1, maxSession: 2, prerequisites: [], resources: [], ...extra });
const B = (id, title, date, slot, hours = 1) => ({ id, title, date, slot, hours, status: 'open' });
const TIGHT = { weekday: [[20, 22]], weekend: [[10, 12]], dailyCapHours: 2 };

export const SPECS = [
  { id: 's01-simple-one', tags: ['simple'], pursuits: [P('p1', 'Read DDIA ch.1', 3, '2026-12-22')] },
  { id: 's02-simple-two', tags: ['simple'], pursuits: [P('p1', 'Read DDIA ch.1', 4, '2026-12-22'), P('p2', 'Run 5k', 3, '2026-12-21', { maxSession: 1 })] },
  { id: 's03-simple-sessions', tags: ['simple'], pursuits: [P('p1', 'Course module 3', 6, '2026-12-22', { minSession: 2, maxSession: 2 })] },
  { id: 's04-tight-exact', tags: ['tight'], template: TIGHT, pursuits: [P('p1', 'Thesis chapter', 14, '2026-12-22')] },
  { id: 's05-tight-deadlines', tags: ['tight'], pursuits: [P('p1', 'Slides', 6, '2026-12-18'), P('p2', 'Report', 6, '2026-12-19'), P('p3', 'Review', 3, '2026-12-22')] },
  { id: 's06-tight-long-sessions', tags: ['tight'], pursuits: [P('p1', 'Deep work', 9, '2026-12-22', { minSession: 3, maxSession: 3 })] },
  { id: 's07-infeasible-total', tags: ['infeasible'], pursuits: [P('p1', 'Big project', 30, '2026-12-22')] },
  { id: 's08-infeasible-deadline', tags: ['infeasible'], pursuits: [P('p1', 'Urgent draft', 8, '2026-12-17')] },
  { id: 's09-infeasible-session', tags: ['infeasible'], template: TIGHT, pursuits: [P('p1', 'Lab session', 6, '2026-12-22', { minSession: 3, maxSession: 3 })] },
  { id: 's10-busy-evenings', tags: ['busy'], pursuits: [P('p1', 'Read', 5, '2026-12-22')],
    items: [B('b1', 'Dinner', '2026-12-16', 19, 2), B('b2', 'Gym', '2026-12-17', 19, 2), B('b3', 'Call', '2026-12-18', 20, 1)] },
  { id: 's11-busy-weekend', tags: ['busy'], pursuits: [P('p1', 'Write post', 6, '2026-12-22')],
    items: [B('b1', 'Trip', '2026-12-19', 9, 3), B('b2', 'Trip', '2026-12-19', 14, 4), B('b3', 'Family', '2026-12-20', 9, 3)] },
  { id: 's12-busy-planned', tags: ['busy'], pursuits: [P('p1', 'Practice', 6, '2026-12-22')],
    items: [B('b1', 'Old block', '2026-12-16', 7, 1), B('b2', 'Old block', '2026-12-17', 19, 2)] },
  { id: 's13-two-weeks', tags: ['multi-week'], days: 14, pursuits: [P('p1', 'Course', 20, '2026-12-29'), P('p2', 'Book', 8, '2026-12-25')] },
  { id: 's14-two-weeks-late', tags: ['multi-week'], days: 14, pursuits: [P('p1', 'Capstone', 12, '2026-12-28', { minSession: 2, maxSession: 3 })] },
  { id: 's15-five-pursuits', tags: ['many'], pursuits: ['A', 'B', 'C', 'D', 'E'].map((x, i) => P(`p${i + 1}`, `Task ${x}`, 3, '2026-12-22', { maxSession: 1 })) },
  { id: 's16-six-mixed', tags: ['many'], pursuits: [P('p1', 'Read', 4, '2026-12-22'), P('p2', 'Run', 3, '2026-12-21', { maxSession: 1 }), P('p3', 'Code', 4, '2026-12-20'),
    P('p4', 'Write', 2, '2026-12-19'), P('p5', 'Call mentor', 1, '2026-12-18'), P('p6', 'Plan Q1', 2, '2026-12-22')] },
  { id: 's17-prereq-chain', tags: ['prerequisites'], pursuits: [P('p1', 'Watch lecture', 2, '2026-12-18'), P('p2', 'Do exercises', 3, '2026-12-20', { prerequisites: ['p1'] }),
    P('p3', 'Write summary', 2, '2026-12-22', { prerequisites: ['p2'] })] },
  { id: 's18-prereq-tight', tags: ['prerequisites'], pursuits: [P('p1', 'Set up env', 2, '2026-12-17'), P('p2', 'Build feature', 6, '2026-12-22', { prerequisites: ['p1'] })] },
  { id: 's19-byday-template', tags: ['preferences'], template: { byDay: { 0: [], 1: [[6, 8]], 2: [[6, 8]], 3: [[6, 8]], 4: [[6, 8]], 5: [[6, 8]], 6: [[8, 12]] }, dailyCapHours: 2 },
    pursuits: [P('p1', 'Morning study', 8, '2026-12-22')] },
  { id: 's20-short-sessions', tags: ['preferences'], pursuits: [P('p1', 'Flashcards', 5, '2026-12-22', { maxSession: 1 }), P('p2', 'Essay', 4, '2026-12-22', { minSession: 2, maxSession: 2 })] },
  { id: 's21-pins-kept', tags: ['pins'], pursuits: [P('p1', 'Read', 4, '2026-12-22')], pins: [{ pursuitId: 'p1', date: '2026-12-19', slot: 9, hours: 2 }] },
  { id: 's22-pins-two', tags: ['pins'], pursuits: [P('p1', 'Read', 4, '2026-12-22'), P('p2', 'Run', 3, '2026-12-21', { maxSession: 1 })],
    pins: [{ pursuitId: 'p2', date: '2026-12-16', slot: 7, hours: 1 }, { pursuitId: 'p1', date: '2026-12-20', slot: 14, hours: 2 }] },
  { id: 's23-chinese', tags: ['chinese'], pursuits: [P('p1', '读《深入理解计算机系统》第3章', 5, '2026-12-22'), P('p2', '跑步 5 公里', 3, '2026-12-21', { maxSession: 1 })] },
  { id: 's24-mixed-cn-en', tags: ['chinese', 'pins'], pursuits: [P('p1', 'LLM eval 项目', 6, '2026-12-22'), P('p2', '复习 SQL window functions', 3, '2026-12-20')],
    pins: [{ pursuitId: 'p1', date: '2026-12-17', slot: 19, hours: 2 }] },
  { id: 's25-daily-habits-30m', tags: ['recurring', 'minutes'], template: { weekday: [['07:00', '08:00'], ['19:00', '22:00']], weekend: [['09:00', '12:00'], ['14:00', '18:00']], dailyCapHours: 4 },
    pursuits: [
      P('v1', 'Watch YouTube video', 2, '2026-12-18'),
      { id: 'r1', title: '每日阅读 30min', kind: 'book', status: 'active', scheduleType: 'recurring', recurrence: { cadence: 'daily', sessionMinutes: 30 }, deadline: null, prerequisites: [], resources: [] },
      { id: 'r2', title: '每日百词斩', kind: 'practice', status: 'active', scheduleType: 'recurring', recurrence: { cadence: 'daily', sessionMinutes: 15 }, deadline: null, prerequisites: [], resources: [] },
    ] },
  { id: 's26-weekly-habit-and-range', tags: ['recurring', 'minutes'], template: { byDay: { 0: [['09:30', '12:00']], 1: [['19:00', '21:30']], 2: [['19:00', '21:30']], 3: [['19:00', '21:30']], 4: [['19:00', '21:30']], 5: [['19:00', '21:30']], 6: [['09:30', '12:00']] },
    ranges: [{ id: 'r-hol', label: 'Break', from: '2026-12-21', to: '2026-12-22', byDay: { 1: [['10:00', '12:00']], 2: [['10:00', '12:00']] } }], dailyCapHours: 3 },
    pursuits: [
      P('p1', 'SQL book', 4, '2026-12-22'),
      { id: 'r1', title: 'Weekdays flashcards', kind: 'practice', status: 'active', scheduleType: 'recurring', recurrence: { cadence: 'weekdays', sessionMinutes: 30 }, deadline: null, prerequisites: [], resources: [] },
      { id: 'r2', title: 'Workout 3x/wk', kind: 'practice', status: 'active', scheduleType: 'recurring', recurrence: { cadence: 'weekly', timesPerWeek: 3, sessionMinutes: 45 }, deadline: null, prerequisites: [], resources: [] },
    ] },
];
