// Sunday check-in (T14, pure): next week's blocks, placed by the same greedy scheduler as Plan from the week targets and
// free time, returned as proposal ops ('add' only). The user applies them; the LLM only words the check-in.
import { addDays, startOfWeek } from './dates.js';
import { buildScheduleInput } from './plan-flow.js';
import { greedySchedule } from './greedy.js';

// ctx is the pace context (roadmapCtx): availability, overrides and the daily cap.
export const nextWeekOps = (data, ctx) => {
  const monday = addDays(startOfWeek(ctx.today), 7);
  const input = buildScheduleInput({ today: monday, nowHour: 0, pursuits: data.pursuits, items: data.items,
    template: { ...ctx.availability, dailyCapHours: ctx.dailyCapHours }, overrides: ctx.overrides ?? {}, weekTargets: data.weekTargets });
  const titles = new Map(data.pursuits.map((p) => [p.id, p.title]));
  return greedySchedule(input).blocks.map((b) => ({ op: 'add', title: titles.get(b.pursuitId) ?? b.pursuitId, date: b.date, slot: b.slot, hours: b.hours,
    category: 'growth', pursuitId: b.pursuitId }));
};
