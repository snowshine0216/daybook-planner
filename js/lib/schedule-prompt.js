// Schedule prompts and answer parsing (pure). The model proposes; js/lib/schedule.js decides.
import { parseClock, formatMin, minToHours } from './time.js';

export const SCHEDULE_VERSION = 'schedule@3'; // @3: 15-min slots, HH:MM windows, recurring pursuits

const SYSTEM = `You are a scheduling assistant. Place work blocks for the user's pursuits into their free time.
Hard rules:
- Blocks are aligned to 15-minute increments (whole hours {pursuitId, date, slot, hours} or minute blocks {pursuitId, date, start:"HH:MM", minutes:15|30|45|60|...}).
- availability windows are [startHour, endHour) or ["HH:MM", "HH:MM"), end-exclusive. Either weekday/weekend, or byDay ("0"=Sun.."6"=Sat), plus optional ranges[] and overrides[date]. Every block must fall completely inside a free-time window of that date.
- Never overlap "busy" events, "pins" or other blocks.
- Total block time per date + planned[date] <= dailyCapHours.
- Recurring pursuits (scheduleType:"recurring"):
  * If requiredDates is given (daily/weekdays/days): place AT MOST ONE block of exact sessionMinutes on EACH date in requiredDates. Never put all sessions on one day or skip a day that fits.
  * If cadence:"weekly": place timesPerWeek blocks of exact sessionMinutes on DISTINCT dates in allowedDates.
  * Any required session that cannot fit must be listed in "unscheduled" with minutes and reason.
- One-off pursuits: each block's duration must be between minSession and maxSession, on or before deadline, within [start, start+days-1], respecting "after" prerequisites. Schedule exactly effortHours (ignore laterHours).
- "pins" are blocks the user placed by hand: copy each one into "blocks" unchanged, and count its time.
- Never give up on hours or recurring sessions that fit. Prefer spreading one-off work across days.
Return JSON only: {"blocks":[{"pursuitId":"p1","date":"YYYY-MM-DD","start":"19:00","minutes":30}],"unscheduled":[{"pursuitId":"p1","minutes":30,"hours":0.5,"reason":"..."}],"notes":"one sentence"}`;

export const buildScheduleMessages = (input) => [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: JSON.stringify(input) },
];

export const buildRepairMessages = (input, proposal, violations) => [
  ...buildScheduleMessages(input),
  { role: 'assistant', content: JSON.stringify(proposal) },
  { role: 'user', content: `Your plan breaks these hard rules:\n${violations.map((v) => `- ${v.message}`).join('\n')}\nReturn a corrected plan for the same input, JSON only, same format.` },
];

const block = (b) => {
  if (typeof b?.start === 'string' || Number.isInteger(b?.startMin) || Number.isInteger(b?.minutes) || Number.isInteger(b?.durationMin)) {
    const startMin = Number.isInteger(b?.startMin) ? b.startMin : parseClock(b?.start);
    const durationMin = Number.isInteger(b?.durationMin) ? b.durationMin : Number.isInteger(b?.minutes) ? b.minutes : Number.isInteger(b?.hours) ? b.hours * 60 : null;
    if (startMin !== null && durationMin !== null && startMin % 60 === 0 && durationMin % 60 === 0 && b?.slot !== undefined && b?.hours !== undefined) {
      return { pursuitId: b?.pursuitId, date: b?.date, slot: startMin / 60, hours: durationMin / 60 };
    }
    return {
      pursuitId: b?.pursuitId, date: b?.date,
      ...(startMin !== null ? { slot: Math.floor(startMin / 60), startMin, start: formatMin(startMin) } : { slot: b?.slot }),
      ...(durationMin !== null ? { durationMin, minutes: durationMin, hours: minToHours(durationMin) } : { hours: b?.hours }),
    };
  }
  return { pursuitId: b?.pursuitId, date: b?.date, slot: b?.slot, hours: b?.hours };
};

const short = (u) => ({
  pursuitId: u?.pursuitId,
  ...(Number.isInteger(u?.minutes) ? { minutes: u.minutes } : {}),
  hours: u?.hours,
  reason: String(u?.reason ?? ''),
});

export const parseProposal = (json) => {
  if (!json || typeof json !== 'object' || !Array.isArray(json.blocks)) return null;
  const unscheduled = Array.isArray(json.unscheduled) ? json.unscheduled.map(short) : [];
  return { blocks: json.blocks.map(block), unscheduled, notes: String(json.notes ?? '') };
};
