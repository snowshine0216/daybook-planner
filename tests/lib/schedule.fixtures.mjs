// Scheduler fixtures (written before the code, T3). Dates fixed: Wed 2026-12-16 .. Tue 2026-12-22.
export const EVENINGS = { weekday: [[7, 8], [19, 22]], weekend: [[9, 12], [14, 18]] };

export const CASE_A = {
  start: '2026-12-16', days: 7, availability: EVENINGS, dailyCapHours: 3,
  busy: [{ date: '2026-12-17', slot: 19, hours: 2, title: 'Dinner with team' }],
  pursuits: [
    { id: 'p1', title: 'DDIA ch.1-3', effortHours: 6, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
    { id: 'p2', title: 'makemore 1-2', effortHours: 4, deadline: '2026-12-21', minSession: 1, maxSession: 2 },
  ],
};

// Real qwen3.8-flash output from the spike (passed): known-good.
export const GOOD_A = { blocks: [
  { pursuitId: 'p2', date: '2026-12-16', slot: 7, hours: 1 }, { pursuitId: 'p1', date: '2026-12-16', slot: 19, hours: 2 },
  { pursuitId: 'p1', date: '2026-12-17', slot: 7, hours: 1 }, { pursuitId: 'p2', date: '2026-12-17', slot: 21, hours: 1 },
  { pursuitId: 'p1', date: '2026-12-18', slot: 19, hours: 2 }, { pursuitId: 'p2', date: '2026-12-19', slot: 9, hours: 2 },
  { pursuitId: 'p1', date: '2026-12-19', slot: 14, hours: 1 },
], unscheduled: [] };

export const CASE_B = {
  start: '2026-12-16', days: 7, availability: EVENINGS, dailyCapHours: 3,
  busy: [{ date: '2026-12-16', slot: 19, hours: 3, title: 'Late meeting' }, { date: '2026-12-18', slot: 20, hours: 2, title: 'Concert' }],
  pursuits: [
    { id: 'p1', title: 'SQL window functions', effortHours: 5, deadline: '2026-12-19', minSession: 1, maxSession: 2 },
    { id: 'p2', title: 'Attention walkthrough', effortHours: 2, deadline: '2026-12-22', minSession: 1, maxSession: 1 },
  ],
};

export const CASE_C_INFEASIBLE = {
  start: '2026-12-16', days: 7, availability: { weekday: [[20, 22]], weekend: [[10, 12]] }, dailyCapHours: 2, busy: [],
  pursuits: [
    { id: 'p1', title: 'fast.ai lessons 1-5', effortHours: 15, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
    { id: 'p2', title: 'Thinking, Fast and Slow part 1', effortHours: 5, deadline: '2026-12-20', minSession: 1, maxSession: 2 },
  ],
};

export const CASE_D = {
  start: '2026-12-16', days: 7, availability: EVENINGS, dailyCapHours: 2,
  busy: [{ date: '2026-12-19', slot: 9, hours: 3, title: '带孩子去公园' }],
  pursuits: [
    { id: 'p1', title: '读《穷查理宝典》前三章', effortHours: 4, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
    { id: 'p2', title: '学习量化回测：backtrader 入门', effortHours: 5, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
  ],
};

// Real qwen3.8-flash output from the spike: 3h on 2026-12-17 with a 2h cap. Known-bad.
export const BAD_QWEN_D = { blocks: [
  { pursuitId: 'p1', date: '2026-12-16', slot: 7, hours: 1 }, { pursuitId: 'p2', date: '2026-12-16', slot: 19, hours: 1 },
  { pursuitId: 'p1', date: '2026-12-17', slot: 19, hours: 2 }, { pursuitId: 'p2', date: '2026-12-17', slot: 7, hours: 1 },
  { pursuitId: 'p1', date: '2026-12-18', slot: 19, hours: 1 }, { pursuitId: 'p2', date: '2026-12-18', slot: 7, hours: 1 },
  { pursuitId: 'p2', date: '2026-12-19', slot: 14, hours: 2 },
], unscheduled: [] };

export const CASE_PREREQ = {
  start: '2026-12-16', days: 7, availability: EVENINGS, dailyCapHours: 3, busy: [],
  pursuits: [
    { id: 'c1', title: 'Course ch.1', effortHours: 3, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
    { id: 'c2', title: 'Course ch.2', effortHours: 2, deadline: '2026-12-22', minSession: 1, maxSession: 2, after: 'c1' },
  ],
};

export const CASE_OVERRIDE = { ...CASE_A, overrides: { '2026-12-16': [], '2026-12-19': [[9, 10]] } };

export const PIN_OK = { pursuitId: 'p1', date: '2026-12-16', slot: 21, hours: 1 };
export const PIN_ON_BUSY = { pursuitId: 'p1', date: '2026-12-17', slot: 19, hours: 1 };

// Many pursuits, multi-week horizon, per-weekday template.
export const CASE_BIG = {
  start: '2026-12-14', days: 21, dailyCapHours: 3, busy: [{ date: '2026-12-15', slot: 19, hours: 3 }],
  availability: { byDay: { 1: [[7, 8], [19, 22]], 2: [[19, 22]], 3: [[7, 8], [19, 22]], 4: [[19, 22]], 5: [[19, 21]], 6: [[9, 12], [14, 17]], 0: [[9, 12]] } },
  pursuits: Array.from({ length: 6 }, (_, i) => ({ id: `q${i}`, title: `Pursuit ${i}`, effortHours: 4 + i, deadline: `2026-12-${20 + i * 2}`, minSession: 1, maxSession: 2 })),
};
