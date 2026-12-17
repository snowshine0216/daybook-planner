// A planner state with one roadmap goal, a standalone pursuit and non-plan data (period goal, plain task) for plan-io tests.
const AT = '2026-12-16T01:00:00.000Z';
export const TODAY = '2026-12-16';
export const STATE = {
  today: TODAY,
  goals: [
    { id: 'goal-1', kind: 'outcome', title: 'Ship a RAG demo', why: 'career', metric: 'demo', startDate: '2026-12-14', targetDate: '2027-02-28', weeklyBudgetHours: 5, done: false, createdAt: AT, updatedAt: AT },
    { id: 'wk-1', period: 'week', key: '2026-W51', title: 'Focus week', done: false, createdAt: AT, updatedAt: AT },
  ],
  milestones: [
    { id: 'ms-1', goalId: 'goal-1', month: '2026-12', title: 'Read DDIA 1-3', doneWhen: 'notes', effortHours: 8, status: 'open', createdAt: AT, updatedAt: AT },
    { id: 'ms-2', goalId: 'goal-1', month: '2027-01', title: 'Retrieval pipeline', doneWhen: 'runs', effortHours: 16, status: 'open', createdAt: AT, updatedAt: AT },
  ],
  pursuits: [
    { id: 'pur-1', goalId: 'goal-1', milestoneId: 'ms-1', kind: 'book', title: 'DDIA ch.1-3', status: 'active', effortHours: 8, deadline: '2026-12-31', minSession: 1, maxSession: 2, prerequisites: [], resources: [], createdAt: AT, updatedAt: AT },
    { id: 'pur-2', goalId: 'goal-1', milestoneId: 'ms-2', kind: 'project', title: 'Retrieval pipeline', status: 'active', effortHours: 16, deadline: '2027-01-31', minSession: 2, maxSession: 4, prerequisites: ['pur-1'], resources: [], createdAt: AT, updatedAt: AT },
    { id: 'pur-3', kind: 'video', title: 'Watch makemore', status: 'active', effortHours: 4, deadline: '2026-12-21', minSession: 1, maxSession: 2, prerequisites: [], resources: ['https://example.com/makemore'], createdAt: AT, updatedAt: AT },
  ],
  weekTargets: [
    { id: 'wt-1', weekKey: '2026-W51', pursuitId: 'pur-1', hours: 3, pinned: false, createdAt: AT, updatedAt: AT },
    { id: 'wt-2', weekKey: '2026-W52', pursuitId: 'pur-1', hours: 5, pinned: true, createdAt: AT, updatedAt: AT },
  ],
  items: [
    { id: 'it-1', title: 'DDIA ch.1-3', date: '2026-12-15', slot: 19, hours: 2, category: 'growth', notes: '', status: 'done', doneAt: '2026-12-15T13:00:00.000Z', defers: [{ from: '2026-12-14', reason: 'tired' }], pursuitId: 'pur-1', planId: 'plan-1', pinned: false, createdAt: AT, updatedAt: AT },
    { id: 'it-2', title: 'DDIA ch.1-3', date: '2026-12-17', slot: 19, hours: 1, category: 'growth', notes: '', status: 'open', doneAt: null, defers: [], pursuitId: 'pur-1', planId: 'plan-1', pinned: true, createdAt: AT, updatedAt: AT },
    { id: 'it-3', title: 'Dentist', date: '2026-12-18', slot: 9, hours: 1, category: 'life', notes: '', status: 'open', doneAt: null, defers: [], createdAt: AT, updatedAt: AT },
  ],
};
export const EMPTY = { today: TODAY, goals: [], milestones: [], pursuits: [], weekTargets: [], items: [] };
