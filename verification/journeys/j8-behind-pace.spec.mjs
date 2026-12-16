// J8 (T14, SPEC §13.8): a goal 2h behind pace shows "behind 2h" in Goals, Overview and the morning brief, and every number in the
// brief's text is one the spec computes itself from the data files (done hours, expected hours, the gap, the block's time).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';

const DATA = process.env.DAYBOOK_DATA_DIR;
const WED = '2026-12-16'; // Wednesday of 2026-W51: Monday + 2 days have passed
const onDisk = (name) => (existsSync(join(DATA, `${name}.json`)) ? JSON.parse(readFileSync(join(DATA, `${name}.json`), 'utf8')) : []);
const api = (page, method, path, body) => page.evaluate(([m, p, b]) => fetch(p, { method: m, headers: { 'content-type': 'application/json', 'x-daybook-confirm': 'DELETE' }, body: b && JSON.stringify(b) }).then((r) => r.status), [method, path, body]);
const task = (id, title, date, slot, hours, extra = {}) => ({ id, title, date, slot, hours, category: 'growth', notes: '', status: 'open', doneAt: null, defers: [], createdAt: 'x', updatedAt: 'x', pursuitId: 'j8-p1', ...extra });
const GOAL = { id: 'j8-goal', kind: 'outcome', title: 'Finish the thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6, status: 'active' };
// Targets: 4h last week + 3h this week; 3h done in total → expected 4 + 3 × 2/7 ≈ 4.9h, so 2h behind.
const SEED = {
  goals: [GOAL],
  milestones: [{ id: 'j8-m1', goalId: GOAL.id, month: '2026-12', title: 'Chapter 2', effortHours: 20, status: 'open' }],
  pursuits: [{ id: 'j8-p1', goalId: GOAL.id, milestoneId: 'j8-m1', kind: 'project', title: 'Outline chapter 2', effortHours: 12, deadline: '2027-01-31', status: 'active', resources: [], prerequisites: [], minSession: 1, maxSession: 2 }],
  weekTargets: [{ id: 'j8-w50', weekKey: '2026-W50', pursuitId: 'j8-p1', hours: 4 }, { id: 'j8-w51', weekKey: '2026-W51', pursuitId: 'j8-p1', hours: 3 }],
  items: [task('j8-d1', 'Outline chapter 2', '2026-12-09', 19, 2, { status: 'done' }), task('j8-d2', 'Outline chapter 2', '2026-12-14', 19, 1, { status: 'done' }),
    task('j8-today', 'Outline chapter 2', WED, 19, 1)],
  notes: [], briefs: [], availability: [], settings: [], // settings cleared: briefs on, as by default
};

// The numbers, counted here from the files: done hours, expected by today (past weeks + this week pro rata), the gap.
const truth = () => {
  const ids = new Set(onDisk('pursuits').filter((p) => p.goalId === GOAL.id).map((p) => p.id));
  const done = onDisk('items').filter((i) => ids.has(i.pursuitId) && i.status === 'done').reduce((a, i) => a + i.hours, 0);
  const t = onDisk('weekTargets').filter((x) => ids.has(x.pursuitId));
  const expected = Math.round((t.filter((x) => x.weekKey < '2026-W51').reduce((a, x) => a + x.hours, 0) + t.filter((x) => x.weekKey === '2026-W51').reduce((a, x) => a + x.hours, 0) * (2 / 7)) * 10) / 10;
  return { done, expected, behind: Math.round(expected - done) };
};

const seed = async (page) => {
  await page.clock.setFixedTime(new Date(`${WED}T07:30:00+08:00`));
  await page.goto('/');
  for (const [c, rows] of Object.entries(SEED)) {
    await api(page, 'DELETE', `/api/data/${c}`);
    for (const r of rows) await api(page, 'PUT', `/api/data/${c}/${r.id}`, r);
  }
  await page.reload();
};

const briefShows = async (page, { shot, check }) => {
  const want = `behind ${truth().behind}h`;
  const card = page.locator('.brief[data-brief="morning"]');
  await expect(card).toHaveAttribute('data-status', 'ready');
  check(`the files say ${want} (done ${truth().done}h of ${truth().expected}h expected)`, want === 'behind 2h', truth());
  check('morning brief: the goal chip says behind 2h', await card.locator('[data-pace]').textContent() === want);
  const text = await card.locator('.brief-text').textContent();
  const allowed = new Set([truth().done, truth().expected, truth().behind, 19, 0]);
  const nums = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  check('every number in the brief text is one counted from the files (done, expected, gap, the 19:00 block)', nums.length >= 3 && nums.every((n) => allowed.has(n)), { text, nums });
  const rec = onDisk('briefs').find((b) => b.id === `morning:${WED}`);
  const g = rec.facts.goals.find((x) => x.title === GOAL.title);
  check('briefs.json: facts hold the same done / expected hours and pace; checks passed', g.doneHours === truth().done && g.expectedHours === truth().expected && g.pace === want && rec.checks.ok, g);
  await shot('brief-behind');
};

const goalsAndOverview = async (page, { shot, check }) => {
  await page.locator('[data-view="goals"]').click();
  const goals = await page.locator(`.goal-card[data-goal-id="${GOAL.id}"] [data-pace]`).textContent();
  check('Goals tab: behind 2h', goals === 'behind 2h', goals);
  await shot('goals-behind');
  await page.locator('[data-view="overview"]').click();
  const ov = await page.locator(`.ov-goals tr[data-goal-id="${GOAL.id}"] [data-pace]`).textContent();
  check('Overview: behind 2h', ov === 'behind 2h', ov);
  await shot('overview-behind');
};

test('J8 behind pace: "behind 2h" in the brief, Goals and Overview, numbers from the files', async ({ page, evidence }) => {
  await seed(page);
  await briefShows(page, evidence);
  await goalsAndOverview(page, evidence);
});
