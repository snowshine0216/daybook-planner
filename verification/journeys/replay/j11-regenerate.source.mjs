// J11 recording source: Regenerate after the journey pins one DDIA block on 12-19 10:00 (the first free spot J11 finds on the
// J3 replayed proposal). The request carries that pin, so the recorded answer shows whether the model keeps it (T6 grade N6).
// Re-record (live, needs keys): node scripts/record-replay.mjs j11-regenerate
import { buildScheduleInput, DEFAULT_TEMPLATE } from '../../../js/lib/plan-flow.js';
import { templateByDay } from '../../../js/lib/free-time.js';
import { buildScheduleMessages, SCHEDULE_VERSION } from '../../../js/lib/schedule-prompt.js';
import { TODAY, NOW_HOUR, CAP, PURSUITS, ITEMS } from './j3-arrange.source.mjs';

export const PIN = { pursuitId: 'j3-ddia', date: '2026-12-19', slot: 10, hours: 1 };
export const input = buildScheduleInput({ today: TODAY, nowHour: NOW_HOUR, pursuits: PURSUITS, items: ITEMS,
  template: { byDay: templateByDay(DEFAULT_TEMPLATE), dailyCapHours: CAP }, pins: [PIN] });

export const job = 'schedule.propose';
export const model = 'deepseek-flash';
export const promptVersion = SCHEDULE_VERSION;
export const messages = buildScheduleMessages(input);
// The provider body holds the user message as a JSON string, so the pin appears with escaped quotes.
export const match = JSON.stringify(JSON.stringify({ pins: [PIN] }).slice(1, -1)).slice(1, -1);
