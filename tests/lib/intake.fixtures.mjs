// Intake fixtures (written before the code, T4). "Today" is fixed: Wed 2026-12-16.
export const TODAY = '2026-12-16';
export const TEXT = [
  '1. Finish reading Designing Data-Intensive Applications ch.1-3 by next Friday https://dataintensive.net/',
  '2. Karpathy makemore videos 1-2 (https://www.youtube.com/watch?v=PaCmpygFfXo), about 4 hours, before 12/21',
  '3. 学完 backtrader 入门教程 https://www.backtrader.com/docu/quickstart/quickstart/ 月底前',
].join('\n');
export const URLS = ['https://dataintensive.net/', 'https://www.youtube.com/watch?v=PaCmpygFfXo', 'https://www.backtrader.com/docu/quickstart/quickstart/'];

export const GOOD = { pursuits: [
  { kind: 'book', title: 'DDIA ch.1-3', effortHours: 6, deadline: '2026-12-25', minSession: 1, maxSession: 2, resources: [URLS[0]], prerequisites: [], assumptions: '~20 pages/hour' },
  { kind: 'video', title: 'makemore videos 1-2', effortHours: 4, deadline: '2026-12-21', minSession: 1, maxSession: 2, resources: [URLS[1]], prerequisites: [] },
  { kind: 'course', title: '学完 backtrader 入门教程', effortHours: 5, deadline: '2026-12-31', minSession: 1, maxSession: 2, resources: [URLS[2]], prerequisites: ['makemore videos 1-2'] },
] };
