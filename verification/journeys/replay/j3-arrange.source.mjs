// J3 recording source: the planner state the journey seeds, and the exact request "Arrange my week" sends for it.
// Re-record (live, needs keys): node scripts/record-replay.mjs j3-arrange
import { buildScheduleInput, DEFAULT_TEMPLATE } from '../../../js/lib/plan-flow.js';
import { templateByDay } from '../../../js/lib/free-time.js';
import { buildScheduleMessages, SCHEDULE_VERSION } from '../../../js/lib/schedule-prompt.js';
import { newPursuit } from '../../../js/lib/pursuits.js';
import { newItem } from '../../../js/lib/model.js';

export const TODAY = '2026-12-16';
export const NOW_HOUR = 10;
export const CAP = 3;
const AT = '2026-12-16T01:00:00.000Z';
export const PURSUITS = [
  newPursuit({ kind: 'book', title: 'Read DDIA ch.1-3 (J3)', effortHours: 6, deadline: '2026-12-22', minSession: 1, maxSession: 2 }, AT, 'j3-ddia'),
  newPursuit({ kind: 'video', title: 'Watch makemore 1-2 (J3)', effortHours: 4, deadline: '2026-12-21', minSession: 1, maxSession: 2 }, AT, 'j3-makemore'),
];
// A DDIA block already planned on 12-18 (linked, from an earlier plan): it counts toward that day's cap (T5 grade B1).
export const ITEMS = [newItem({ title: 'Team dinner', date: '2026-12-17', slot: 19, hours: 2, category: 'life' }, AT, 'j3-dinner'),
  { ...newItem({ title: 'Read DDIA ch.1-3 (J3)', date: '2026-12-18', slot: 19, hours: 2, category: 'growth' }, AT, 'j3-earlier'), pursuitId: 'j3-ddia' }];
export const input = buildScheduleInput({ today: TODAY, nowHour: NOW_HOUR, pursuits: PURSUITS, items: ITEMS, template: { byDay: templateByDay(DEFAULT_TEMPLATE), dailyCapHours: CAP }, pins: [] }); // as the app sends it since T6 (per-day free time)

export const job = 'schedule.propose';
export const model = 'deepseek-flash';
export const promptVersion = SCHEDULE_VERSION;
export const messages = buildScheduleMessages(input);
export const match = 'Watch makemore 1-2 (J3)';
