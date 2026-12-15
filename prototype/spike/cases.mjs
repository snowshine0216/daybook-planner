// Throwaway spike fixtures: scheduling scenarios. Dates are fixed so runs are comparable.
const evenings = { weekday: [[7, 8], [19, 22]], weekend: [[9, 12], [14, 18]] };

export const CASES = [
  {
    id: 'A-simple-book-course',
    feasible: true,
    input: {
      start: '2026-12-16', days: 7, availability: evenings, dailyCapHours: 3,
      busy: [{ date: '2026-12-17', slot: 19, hours: 2, title: 'Dinner with team' }],
      pursuits: [
        { id: 'p1', kind: 'book', title: 'Read "Designing Data-Intensive Applications" ch.1-3', effortHours: 6, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
        { id: 'p2', kind: 'course', title: 'Andrej Karpathy makemore videos 1-2', effortHours: 4, deadline: '2026-12-21', minSession: 1, maxSession: 2 },
      ],
    },
  },
  {
    id: 'B-tight-deadline-conflicts',
    feasible: true,
    input: {
      start: '2026-12-16', days: 7, availability: evenings, dailyCapHours: 3,
      busy: [
        { date: '2026-12-16', slot: 19, hours: 3, title: 'Late meeting' },
        { date: '2026-12-18', slot: 20, hours: 2, title: 'Concert' },
      ],
      pursuits: [
        { id: 'p1', kind: 'skill', title: 'Finish SQL window-functions exercises', effortHours: 5, deadline: '2026-12-19', minSession: 1, maxSession: 2 },
        { id: 'p2', kind: 'video', title: 'Watch "Attention is all you need" walkthrough', effortHours: 2, deadline: '2026-12-22', minSession: 1, maxSession: 1 },
      ],
    },
  },
  {
    id: 'C-infeasible-must-report',
    feasible: false,
    input: {
      start: '2026-12-16', days: 7, availability: { weekday: [[20, 22]], weekend: [[10, 12]] }, dailyCapHours: 2,
      busy: [],
      pursuits: [
        { id: 'p1', kind: 'course', title: 'Complete fast.ai lesson 1-5', effortHours: 15, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
        { id: 'p2', kind: 'book', title: 'Read "Thinking, Fast and Slow" part 1', effortHours: 5, deadline: '2026-12-20', minSession: 1, maxSession: 2 },
      ],
    },
  },
  {
    id: 'D-chinese-input',
    feasible: true,
    input: {
      start: '2026-12-16', days: 7, availability: evenings, dailyCapHours: 2,
      busy: [{ date: '2026-12-19', slot: 9, hours: 3, title: '带孩子去公园' }],
      pursuits: [
        { id: 'p1', kind: 'book', title: '读《穷查理宝典》前三章', effortHours: 4, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
        { id: 'p2', kind: 'skill', title: '学习量化回测：完成 backtrader 入门教程', effortHours: 5, deadline: '2026-12-22', minSession: 1, maxSession: 2 },
      ],
    },
  },
];
