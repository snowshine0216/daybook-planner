// Roadmap fixtures (T7): a 2-goal tree like the prototype's sample, known-good and known-bad variants.
// Today is Wed 2026-12-16. Free time: weekdays 7-8 + 19-22, weekends 9-12 + 14-18, cap 3h/day → 21h a week.
export const TODAY = '2026-12-16';
export const CTX = { today: TODAY, availability: { weekday: [[7, 8], [19, 22]], weekend: [[9, 12], [14, 18]] }, dailyCapHours: 3 };

const P = (key, milestoneKey, title, effortHours, deadline, extra = {}) =>
  ({ key, milestoneKey, kind: 'other', title, effortHours, deadline, minSession: 1, maxSession: 2, resources: [], ...extra });
const M = (key, goalKey, month, title, effortHours) => ({ key, goalKey, month, title, doneWhen: '', effortHours });

export const GOOD = {
  goals: [
    { key: 'g1', title: 'LLM evaluation engineer', why: 'career', metric: 'offer', startDate: '2026-12-14', targetDate: '2027-06-30', weeklyBudgetHours: 10 },
    { key: 'g2', title: 'Half marathon', why: 'health', metric: 'finish 21.1 km', startDate: '2026-12-14', targetDate: '2027-04-12', weeklyBudgetHours: 4 },
  ],
  milestones: [
    M('g1m1', 'g1', '2026-12', 'Foundations: DDIA, makemore, SQL', 16), M('g1m2', 'g1', '2027-01', 'Eval harness for a small RAG app', 36),
    M('g1m3', 'g1', '2027-02', 'Error analysis + judge calibration', 36), M('g1m4', 'g1', '2027-03', 'Publish repo + write-up', 30),
    M('g1m5', 'g1', '2027-04', 'Interview prep', 24), M('g1m6', 'g1', '2027-05', 'Applications', 20), M('g1m7', 'g1', '2027-06', 'Buffer / offers', 10),
    M('g2m1', 'g2', '2026-12', 'Base: 3 runs a week', 8), M('g2m2', 'g2', '2027-01', 'Long run to 12 km', 14),
    M('g2m3', 'g2', '2027-02', 'Long run to 16 km', 16), M('g2m4', 'g2', '2027-03', 'Peak 18 km, then taper', 14), M('g2m5', 'g2', '2027-04', 'Race week', 4),
  ],
  pursuits: [
    P('p1', 'g1m1', 'DDIA ch.1-3', 8, '2026-12-25', { kind: 'book', resources: ['https://dataintensive.net/'] }),
    P('p2', 'g1m1', 'makemore 1-2', 4, '2026-12-21', { kind: 'video' }),
    P('p3', 'g1m1', 'SQL window functions', 4, '2026-12-31', { kind: 'skill' }),
    P('p4', 'g1m2', 'Eval harness', 36, '2027-01-31', { kind: 'project', after: 'p1' }),
    P('p5', 'g2m1', 'Base runs', 8, '2026-12-31', { kind: 'practice', maxSession: 1 }),
    P('p6', 'g2m2', 'Long runs to 12 km', 14, '2027-01-31', { kind: 'practice', maxSession: 2 }),
  ],
  weekTargets: [],
};

const withMilestone = (key, patch) => ({ ...GOOD, milestones: GOOD.milestones.map((m) => (m.key === key ? { ...m, ...patch } : m)) });
const withPursuit = (key, patch) => ({ ...GOOD, pursuits: GOOD.pursuits.map((p) => (p.key === key ? { ...p, ...patch } : p)) });

// January needs 52h from a 10h/week goal: 31 days ≈ 4.4 weeks → 44h. Fix: move work, cut scope or raise the budget.
export const OVER_BUDGET_JAN = withPursuit('p4', { effortHours: 52 });
export const OVER_BUDGET_JAN_MS = { ...OVER_BUDGET_JAN, milestones: OVER_BUDGET_JAN.milestones.map((m) => (m.key === 'g1m2' ? { ...m, effortHours: 52 } : m)) };
export const OUTSIDE_RANGE = withMilestone('g2m5', { month: '2027-05' });
export const BAD_DATES = { ...GOOD, goals: GOOD.goals.map((g) => (g.key === 'g2' ? { ...g, targetDate: '2026-12-01' } : g)) };
export const PURSUIT_LATE = withPursuit('p2', { deadline: '2027-01-05' });
export const AFTER_LOOP = { ...GOOD, pursuits: GOOD.pursuits.map((p) => (p.key === 'p1' ? { ...p, after: 'p4' } : p)) };
// Every December pursuit due this Friday: this week needs more than the 15h left in it.
export const OVER_CAPACITY_WEEK = { ...GOOD, pursuits: GOOD.pursuits.map((p) => (['p1', 'p3', 'p5'].includes(p.key) ? { ...p, deadline: '2026-12-18' } : p)) };
