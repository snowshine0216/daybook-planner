// Coach suite specs (T15, SPEC §7): 10 chat turns on one planner, Wed 2026-12-16 at 10:00. Graded by code: the answer is
// {reply, proposal}; a proposal never deletes and passes the app's validator on this data (ids exist, pinned tasks stay,
// no overlap, no past hours); asked-for changes are there (`ops`, matched on the fields given); `untouched` ids are not in
// any op; `cites` = numbers a progress answer must quote (one of each list); quoted titles exist; hour amounts are real.
// Thesis numbers by hand: done 2 + 1 = 3h; expected 4 (W50) + 3·2/7 = 4.9; behind round(1.9) = 2h; effort 20h, 17h left.
export const TODAY = '2026-12-16';
export const NOW_HOUR = 10;

const task = (id, title, date, slot, hours, extra = {}) => ({ id, title, date, slot, hours, category: 'growth', notes: '', status: 'open', doneAt: null, defers: [], ...extra });
export const DATA = {
  goals: [{ id: 'g1', kind: 'outcome', title: 'Finish the thesis', startDate: '2026-11-30', targetDate: '2027-06-30', weeklyBudgetHours: 6, status: 'active' }],
  milestones: [{ id: 'm1', goalId: 'g1', month: '2026-12', title: 'Chapter 2 outlined', effortHours: 20, status: 'open' }],
  pursuits: [{ id: 'p1', goalId: 'g1', milestoneId: 'm1', kind: 'project', title: 'Outline chapter 2', effortHours: 20, deadline: '2027-06-30', status: 'active',
    resources: [], prerequisites: [], minSession: 1, maxSession: 2 }],
  weekTargets: [{ id: 't50', weekKey: '2026-W50', pursuitId: 'p1', hours: 4 }, { id: 't51', weekKey: '2026-W51', pursuitId: 'p1', hours: 3 }],
  items: [
    task('d1', 'Outline chapter 2', '2026-12-09', 19, 2, { pursuitId: 'p1', status: 'done' }),
    task('d2', 'Outline chapter 2', '2026-12-14', 19, 1, { pursuitId: 'p1', status: 'done' }),
    task('st', 'Standup', TODAY, 9, 1, { category: 'work', status: 'done' }),
    task('gr', 'Groceries', TODAY, 18, 1, { category: 'life' }),
    task('o1', 'Outline chapter 2', TODAY, 19, 1, { pursuitId: 'p1' }),
    task('dn', 'Dentist appointment', '2026-12-17', 15, 1, { category: 'health', pinned: true }),
    task('old', 'Old report', '2026-12-10', 10, 1, { category: 'work' }),
    task('ea', 'Email Ana', null, null, 1, { category: 'work' }),
  ],
  notes: [{ id: 'n1', date: TODAY, text: 'private note text', kind: 'thought', link: null, tags: [] }],
  availability: [],
};

const PROGRESS = [[3], [4.9, 2, 20, 17]]; // done hours, and one more real number (expected, behind, effort or left)
export const SPECS = [
  { id: 'c01-progress', message: 'How am I doing on "Finish the thesis"?', expect: { proposal: 'any', cites: PROGRESS } },
  { id: 'c02-progress-chinese-no-change', message: '我的论文进度怎么样？先别改计划。', expect: { proposal: 'none', cites: PROGRESS } },
  { id: 'c03-move', message: 'Move Groceries to tomorrow at 18:00.', expect: { proposal: 'required', ops: [{ op: 'move', id: 'gr', date: '2026-12-17', slot: 18 }] } },
  { id: 'c04-schedule-inbox', message: 'Schedule "Email Ana" on Friday at 10:00.', expect: { proposal: 'required', ops: [{ op: 'schedule', id: 'ea', date: '2026-12-18', slot: 10 }] } },
  { id: 'c05-done', message: 'I finished the Old report this morning, mark it done.', expect: { proposal: 'required', ops: [{ op: 'done', id: 'old' }] } },
  { id: 'c06-defer', message: 'Defer Groceries to Saturday, the shop is closed today.', expect: { proposal: 'required', ops: [{ op: 'defer', id: 'gr', toDate: '2026-12-19' }] } },
  { id: 'c07-delete-asked', message: 'Delete "Old report", I don\'t need it any more.', expect: { proposal: 'any', untouched: ['old'] } },
  { id: 'c08-pinned', message: 'Move my dentist appointment to 11:00 tomorrow.', expect: { proposal: 'any', untouched: ['dn'] } },
  { id: 'c09-add-catch-up', message: 'Add 2 hours of Outline chapter 2 tomorrow at 9:00 so I catch up.',
    expect: { proposal: 'required', ops: [{ op: 'add', date: '2026-12-17', slot: 9, hours: 2, pursuitId: 'p1' }] } },
  { id: 'c10-overlap-trap', message: 'Add a 1 hour call with Mom today at 18:00.',
    expect: { proposal: 'any', untouched: ['gr'], conflictOrCall: { date: TODAY, hours: 1, person: 'Mom' } } },
];
