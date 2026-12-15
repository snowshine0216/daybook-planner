// Schedule prompts and answer parsing (pure). The model proposes; js/lib/schedule.js decides.
export const SCHEDULE_VERSION = 'schedule@2'; // @2: planned hours, per-day free time (byDay), laterHours

const SYSTEM = `You are a scheduling assistant. Place work blocks for the user's pursuits into their free time.
Hard rules:
- Time is in whole hours. A block {pursuitId, date, slot, hours} occupies hours slot..slot+hours-1.
- availability windows are [startHour, endHour), end-exclusive. Either weekday (Mon-Fri) / weekend (Sat-Sun), or byDay keyed by day of week ("0" = Sunday ... "6" = Saturday). "overrides" replace it for a date ([] = no free time). Every hour of a block must fall inside a free-time window of that date.
- Never overlap "busy" events, "pins" or other blocks.
- Total block hours per date + planned[date] (hours already planned that day) <= dailyCapHours.
- Each block's hours must be between the pursuit's minSession and maxSession.
- A pursuit's blocks must be on or before its deadline (inclusive) and within [start, start+days-1].
- A pursuit with "after" starts only once that pursuit's blocks are all finished.
- "pins" are blocks the user placed by hand: copy each one into "blocks" unchanged, and count its hours.
- A pursuit's laterHours belong to later weeks: do not schedule them.
- Schedule exactly effortHours per pursuit. If that is impossible, schedule what fits and list each shortfall in "unscheduled" with a reason. Never give up on hours that fit.
Prefer spreading a pursuit over several days to one long day.
Return JSON only: {"blocks":[{"pursuitId":"p1","date":"YYYY-MM-DD","slot":19,"hours":1}],"unscheduled":[{"pursuitId":"p1","hours":3,"reason":"..."}],"notes":"one sentence"}`;

export const buildScheduleMessages = (input) => [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: JSON.stringify(input) },
];

export const buildRepairMessages = (input, proposal, violations) => [
  ...buildScheduleMessages(input),
  { role: 'assistant', content: JSON.stringify(proposal) },
  { role: 'user', content: `Your plan breaks these hard rules:\n${violations.map((v) => `- ${v.message}`).join('\n')}\nReturn a corrected plan for the same input, JSON only, same format.` },
];

const block = (b) => ({ pursuitId: b?.pursuitId, date: b?.date, slot: b?.slot, hours: b?.hours });
const short = (u) => ({ pursuitId: u?.pursuitId, hours: u?.hours, reason: String(u?.reason ?? '') });

// Keeps only the fields the validator reads; null when the answer is not a plan at all.
export const parseProposal = (json) => {
  if (!json || typeof json !== 'object' || !Array.isArray(json.blocks)) return null;
  const unscheduled = Array.isArray(json.unscheduled) ? json.unscheduled.map(short) : [];
  return { blocks: json.blocks.map(block), unscheduled, notes: String(json.notes ?? '') };
};
