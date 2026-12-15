// Breakdown suite specs (T10, SPEC §7): 12 roadmaps. Today is Wed 2026-12-16, default free time, cap 3h/day.
// expect.goals: one per goal, matched by a title keyword, with the asks the text states (target date, weekly budget) and the
// month range a milestone may use. expect.lines: each roadmap line must map to ≥1 milestone or pursuit (a keyword in a title).
// expect.infeasible: the text cannot fit as written → the app must report the shortfall (asks kept, a budget check red).
export const TODAY = '2026-12-16';
const G = (match, targetDate, weeklyBudgetHours, from, to) => ({ match, targetDate, weeklyBudgetHours, from, to });

export const SPECS = [
  { id: 'b01-one-goal', text: '## Learn SQL by 2027-01-31 (~4h/week)\n- Dec: basics, joins\n- Jan: window functions',
    goals: [G(['sql'], '2027-01-31', 4, '2026-12', '2027-01')], lines: [['basic', 'join'], ['window']], infeasible: false },
  { id: 'b02-two-goals', text: '## Goal 1: Ship a RAG demo by 2027-02-28 (~5h/week)\n- Dec: read DDIA ch.1-3 (8h)\n- Jan: build retrieval (16h)\n- Feb: eval + write-up (14h)\n\n## Goal 2: Run 10 km by 2027-01-31 (~3h/week)\n- Dec: run 3x a week\n- Jan: build up to 10 km',
    goals: [G(['rag'], '2027-02-28', 5, '2026-12', '2027-02'), G(['10 km', '10km', 'run'], '2027-01-31', 3, '2026-12', '2027-01')],
    lines: [['ddia', 'data-intensive'], ['retrieval'], ['eval', 'write'], ['run'], ['10 km', '10km', 'build up']], infeasible: false },
  { id: 'b03-chinese', text: '## 目标：2027年3月底前通过 N2 日语考试（每周6小时）\n- 12月：语法 N3 复习\n- 1月：N2 语法\n- 2月：阅读和听力\n- 3月：模拟考试',
    goals: [G(['n2', '日语'], '2027-03-31', 6, '2026-12', '2027-03')], lines: [['n3', '复习'], ['n2 语法', '语法'], ['阅读', '听力'], ['模拟']], infeasible: false },
  { id: 'b04-overloaded', text: '## Thesis by 2026-12-31 (~4h/week)\n- Dec: write all 5 chapters (60h)',
    goals: [G(['thesis'], '2026-12-31', 4, '2026-12', '2026-12')], lines: [['chapter', 'write', 'thesis']], infeasible: true },
  { id: 'b05-twelve-months', text: '## Become an ML engineer by 2027-11-30 (~8h/week)\n- Dec: Python refresh\n- Jan-Feb: linear algebra + stats\n- Mar-May: ML course (Andrew Ng)\n- Jun-Aug: deep learning projects\n- Sep-Oct: portfolio\n- Nov: apply to jobs',
    goals: [G(['ml', 'machine learning'], '2027-11-30', 8, '2026-12', '2027-11')],
    lines: [['python'], ['linear algebra', 'algebra', 'stat'], ['course', 'ng'], ['deep learning', 'project'], ['portfolio'], ['apply', 'job']], infeasible: false },
  { id: 'b06-vague', text: 'I want to get fit and read more next year. Maybe 3 hours a week.',
    goals: [], lines: [['fit', 'exercise', 'workout', 'run'], ['read', 'book']], infeasible: false },
  { id: 'b07-three-goals', text: '1) AWS SAA exam by 2027-02-28, 4h/week: course in Dec-Jan, practice exams in Feb\n2) 4 blog posts by 2027-01-31, 2h/week\n3) Piano: 20 minutes daily practice until 2027-03-31, 2h/week',
    goals: [G(['aws', 'saa'], '2027-02-28', 4, '2026-12', '2027-02'), G(['blog', 'post'], '2027-01-31', 2, '2026-12', '2027-01'), G(['piano'], '2027-03-31', 2, '2026-12', '2027-03')],
    lines: [['course'], ['practice exam', 'mock', 'exam'], ['post', 'blog'], ['piano']], infeasible: false },
  { id: 'b08-markdown-dates', text: '# Q1 plan\n\n## Kubernetes CKA — target 2027-03-15 — 5h/week\n\n| Month | Topic |\n|---|---|\n| 2027-01 | core concepts, pods |\n| 2027-02 | networking, storage |\n| 2027-03 | mock exams |',
    goals: [G(['cka', 'kubernetes'], '2027-03-15', 5, '2027-01', '2027-03')], lines: [['pod', 'core'], ['network', 'storage'], ['mock', 'exam']], infeasible: false },
  { id: 'b09-overloaded-two', text: '## Goal A: write a book draft (80h) by 2027-01-31 at 5h/week\n## Goal B: 10 practice interviews (20h) by 2027-01-15 at 3h/week',
    goals: [G(['book', 'draft'], '2027-01-31', 5, '2026-12', '2027-01'), G(['interview'], '2027-01-15', 3, '2026-12', '2027-01')], lines: [['book', 'draft', 'chapter'], ['interview']], infeasible: true },
  { id: 'b10-chinese-mixed', text: '目标：2027-02-28 前完成 LLM evaluation 小项目，每周 5 小时\n- 12月：读 3 篇 eval 论文\n- 1月：搭 eval harness\n- 2月：写报告 + 开源',
    goals: [G(['llm', 'eval'], '2027-02-28', 5, '2026-12', '2027-02')], lines: [['论文', 'paper'], ['harness'], ['报告', '开源', 'report']], infeasible: false },
  { id: 'b11-starts-later', text: '## Spanish A2 from 2027-02-01 to 2027-05-31 (3h/week)\n- Feb: grammar basics\n- Mar: vocabulary 500 words\n- Apr: conversation practice\n- May: A2 mock test',
    goals: [G(['spanish', 'a2'], '2027-05-31', 3, '2027-02', '2027-05')], lines: [['grammar'], ['vocab'], ['conversation'], ['mock', 'test']], infeasible: false },
  { id: 'b12-short-sprint', text: '## Finish the side project MVP by 2026-12-31 (~6h/week)\n- this week: auth + database (6h)\n- next week: UI + deploy (6h)',
    goals: [G(['mvp', 'side project', 'project'], '2026-12-31', 6, '2026-12', '2026-12')], lines: [['auth', 'database'], ['ui', 'deploy']], infeasible: false },
];
