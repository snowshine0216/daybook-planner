// J12b replay source: CRAFTED, not recorded. The T7 grade B1 path needs a repair that "fixes" a roadmap by rewriting what
// the user asked (cut effort, moved a date). A live model does that only sometimes (the live repro, ¥0.08, is in
// verification/verdicts/T7.md), so both answers are written here to drive the guard deterministically.
// Rebuild the JSON: node verification/journeys/replay/j12b-guard.source.mjs > verification/journeys/replay/j12b-guard.json
// The repair entry comes first: it matches a marker that only the repair request carries (the first answer's note).
export const ROADMAP_B = `## Goal A (J12b): AWS SAA exam by 2027-02-28 (~4h/week)
- Dec: course part 1 (6h)
- Jan: course part 2 (20h)
- Feb: practice exams (8h)

## Goal B (J12b): 4 blog posts by 2027-01-31 (~2h/week)
- Dec: posts 1-2 (4h)
- Jan: posts 3-4 (12h)`;

const P = (key, milestoneKey, title, effortHours, deadline, extra = {}) => ({ key, milestoneKey, kind: 'other', title, effortHours, deadline, minSession: 1, maxSession: 2, resources: [], ...extra });
const FIRST = {
  goals: [
    { key: 'ga', title: 'AWS SAA exam', why: 'cloud role', metric: 'pass SAA-C03', startDate: '2026-12-16', targetDate: '2027-02-28', weeklyBudgetHours: 4 },
    { key: 'gb', title: '4 blog posts', why: 'writing habit', metric: '4 posts live', startDate: '2026-12-16', targetDate: '2027-01-31', weeklyBudgetHours: 2 },
  ],
  milestones: [
    { key: 'ma1', goalKey: 'ga', month: '2026-12', title: 'Course part 1', doneWhen: 'part 1 videos done', effortHours: 6 },
    { key: 'ma2', goalKey: 'ga', month: '2027-01', title: 'Course part 2', doneWhen: 'part 2 videos done', effortHours: 20 },
    { key: 'ma3', goalKey: 'ga', month: '2027-02', title: 'Practice exams', doneWhen: 'two mocks over 80%', effortHours: 8 },
    { key: 'mb1', goalKey: 'gb', month: '2026-12', title: 'Posts 1-2', doneWhen: '2 posts live', effortHours: 4 },
    { key: 'mb2', goalKey: 'gb', month: '2027-01', title: 'Posts 3-4', doneWhen: '4 posts live', effortHours: 12 },
  ],
  pursuits: [
    P('pa1', 'ma1', 'Course part 1', 6, '2026-12-31', { kind: 'course' }), P('pa2', 'ma2', 'Course part 2', 20, '2027-01-31', { kind: 'course', after: 'pa1' }),
    P('pb1', 'mb1', 'Posts 1-2', 4, '2026-12-31', { kind: 'project' }), P('pb2', 'mb2', 'Posts 3-4', 12, '2027-01-31', { kind: 'project', after: 'pb1' }),
  ],
  notes: 'J12B-FIRST: Goal B needs about 16h at 2h/week before 2027-01-31; the app reports the shortfall.',
};
// What B1 saw: the repair cut stated effort and moved a stated date until every check passed.
const REPAIR = {
  ...FIRST,
  goals: FIRST.goals.map((g) => (g.key === 'gb' ? { ...g, targetDate: '2027-02-28' } : g)),
  milestones: FIRST.milestones.map((m) => (m.key === 'ma2' ? { ...m, effortHours: 13 } : m)),
  pursuits: FIRST.pursuits.map((p) => (p.key === 'pa2' ? { ...p, effortHours: 13 } : p)),
  notes: 'J12B-REPAIR: trimmed the course to 13h and moved the posts to February so everything fits.',
};

const entry = (match, job, answer, usage) => ({ match, job, model: 'deepseek-flash', crafted: true,
  body: { choices: [{ message: { content: JSON.stringify(answer) } }], usage } });

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify({ entries: [
    entry('J12B-FIRST', 'roadmap.repair', REPAIR, { prompt_tokens: 2100, completion_tokens: 900 }),
    entry('Goal A (J12b): AWS SAA exam', 'roadmap.breakdown', FIRST, { prompt_tokens: 600, completion_tokens: 800 }),
  ] }, null, 2));
}
