// Schedule grader (T10, deterministic): the app's own validator on the model's plan, plus the gold feasibility.
// Pass = no hard-rule violation: no overlap, inside free time, daily cap, sessions, deadlines, horizon, known ids, pins kept,
// prerequisites, and every hour either placed or reported as not fitting (never given up on hours that fit).
import { validateSchedule } from '../../js/lib/schedule.js';
import { parseProposal } from '../../js/lib/schedule-prompt.js';

// The locked gold (T10 grade S1): never leave more hours unscheduled than the rule-based plan did when the gold was made.
const goldCodes = (c, proposal) => (proposal.unscheduled.reduce((a, u) => a + u.hours, 0) > c.expect.greedyShortHours ? ['gave_up_gold'] : []);

export const gradeSchedule = (c, json) => {
  const proposal = parseProposal(json);
  if (!proposal) return { pass: false, codes: ['shape'], json: false };
  const codes = [...new Set([...validateSchedule(c.input, proposal).map((v) => v.code), ...goldCodes(c, proposal)])];
  const placed = proposal.blocks.reduce((a, b) => a + b.hours, 0);
  return { pass: codes.length === 0, codes, json: true, placed, honest: c.expect.feasible || codes.length === 0 };
};
