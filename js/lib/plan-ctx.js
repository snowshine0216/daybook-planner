// The scheduler's view of the person's week (pure): free time, daily cap and what accepted goals already hold
// (T7 grade S4, N12). Shared by the app, `npm run brief` and the evals.
import { committedOf } from './roadmap-load.js';
import { availabilityOf, freeOverrides, capOf } from './free-time.js';
import { DEFAULT_TEMPLATE } from './plan-flow.js';

export const roadmapCtx = (s) => {
  const free = availabilityOf(s.availability, DEFAULT_TEMPLATE);
  return { today: s.today, nowHour: s.nowHour, availability: { byDay: free.byDay, ranges: free.ranges }, overrides: freeOverrides(free),
    dailyCapHours: s.planCap ?? capOf(s.availability) ?? 3, committed: committedOf(s) };
};
