// Schedule grader (T10, deterministic): the app's own validator on the model's plan, plus the gold feasibility.
// Pass = no hard-rule violation: no overlap, inside free time, daily cap, sessions, deadlines, horizon, known ids, pins kept,
// prerequisites, recurring dates, and every minute either placed or reported as not fitting (never given up).
import { validateSchedule } from '../../js/lib/schedule.js';
import { parseProposal } from '../../js/lib/schedule-prompt.js';
import { blockDurationMin, shortMinutes } from '../../js/lib/schedule-blocks.js';

const shortHours = (u) => (shortMinutes(u) ?? 0) / 60;
const goldCodes = (c, proposal) => (proposal.unscheduled.reduce((a, u) => a + shortHours(u), 0) > c.expect.greedyShortHours + 1e-6 ? ['gave_up_gold'] : []);

export const gradeSchedule = (c, json) => {
  const proposal = parseProposal(json);
  if (!proposal) return { pass: false, codes: ['shape'], json: false };
  const codes = [...new Set([...validateSchedule(c.input, proposal).map((v) => v.code), ...goldCodes(c, proposal)])];
  const placed = Math.round((proposal.blocks.reduce((a, b) => a + (blockDurationMin(b) ?? 0), 0) / 60) * 100) / 100;
  return { pass: codes.length === 0, codes, json: true, placed, honest: c.expect.feasible || codes.length === 0 };
};
