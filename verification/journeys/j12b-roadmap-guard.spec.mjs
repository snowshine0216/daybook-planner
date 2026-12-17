// J12b (T7 re-grade): a roadmap that cannot fit as written. The repair "fixes" it by cutting effort and moving a date
// (crafted replay j12b-guard), so its answer is not used: the first answer stays, the changes and the model's note show,
// and the shortfall comes with options. Then I pick an option, move work myself, add a pursuit with a prerequisite, add and
// remove a goal, see an incomplete row block accept, accept, and tick a milestone on its goal card (it stays after reload).
import { test, expect } from './evidence.mjs';
import { api } from './plan-helpers.mjs';
import { TODAY, NOW_HOUR } from './replay/j3-arrange.source.mjs';
import { ROADMAP_B } from './replay/j12b-guard.source.mjs';

const CLEAR = ['items', 'pursuits', 'availability', 'goals', 'milestones', 'weekTargets', 'roadmaps'];
const seed = async (page) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T${String(NOW_HOUR).padStart(2, '0')}:00:00+08:00`));
  await page.goto('/');
  await Promise.all(CLEAR.map((c) => api(page, 'DELETE', `/api/data/${c}`, null, { 'x-daybook-confirm': 'DELETE' })));
  await page.goto('/#goals');
  await page.reload();
};
const text = (page, sel) => page.locator(sel).first().textContent();
const field = (page, kind, key, name) => page.locator(`[data-rm="${kind}"][data-key="${key}"][data-field="${name}"]`);
const setField = async (page, kind, key, name, value) => { const f = field(page, kind, key, name); await f.fill(value); await f.press('Tab'); };

const breakdown = async (page, { shot, check }) => {
  await page.locator('[data-roadmap-text]').fill(ROADMAP_B);
  await page.getByRole('button', { name: 'Break it down' }).click();
  await page.locator('#roadmap-checks').waitFor();
  await shot('repair-rejected', { fullPage: true });
  const changes = await page.locator('.rm-changed li').allTextContents();
  check('the repair that rewrote my asks is not used, and each change is named', /repair changed what you asked/.test(await text(page, '#rm-source'))
    && changes.join('|') === 'AWS SAA exam: effort 34h → 27h|4 blog posts: target 2027-01-31 → 2027-02-28', changes);
  check('the tree keeps what I wrote: 20h course in January, posts by 2027-01-31', (await field(page, 'pursuits', 'pa2', 'effortHours').inputValue()) === '20'
    && (await field(page, 'goals', 'gb', 'targetDate').inputValue()) === '2027-01-31');
  check("the model's own note is shown", /J12B-FIRST: Goal B needs about 16h/.test(await text(page, '.rm-notes')));
  check('January of Goal A is flagged over budget', (await page.locator('tr.rm-ms.over[data-milestone="ma2"] .tag.bad').textContent()) === 'over');
  check('Goal B does not fit and offers options to pick', /4 blog posts does not fit/.test(await text(page, '[data-goal-options="gb"]'))
    && (await page.getByRole('button', { name: 'Raise the budget to 3h/week' }).count()) === 1 && (await page.getByRole('button', { name: /Move the target to 2027-0/ }).count()) === 1);
};

const fixIt = async (page, { shot, check }) => {
  await page.getByRole('button', { name: 'Raise the budget to 3h/week' }).click();
  await expect(page.locator('[data-goal-options="gb"]')).toHaveCount(0);
  check('picking "raise the budget" sets 3h/week on Goal B and pins it', (await field(page, 'goals', 'gb', 'weeklyBudgetHours').inputValue()) === '3'
    && (await page.locator('tr.rm-goal.pinned[data-goal="gb"]').count()) === 1);
  await setField(page, 'pursuits', 'pa2', 'effortHours', '17');
  await setField(page, 'milestones', 'ma3', 'effortHours', '11');
  await expect(page.locator('#roadmap-checks li.bad')).toHaveCount(0);
  check('moving 3h of the course from January to February turns every check green', true);
  await page.locator('[data-action="rm-add-pursuit"][data-milestone="ma1"]').click();
  const row = page.locator('tr.rm-pursuit.pinned').filter({ has: page.locator('input[value="New pursuit"]') });
  const key = await row.getAttribute('data-pursuit');
  await setField(page, 'pursuits', key, 'title', 'Lab: IAM basics');
  await page.locator(`select[data-key="${key}"][data-field="after"]`).selectOption({ label: 'after Course part 1' });
  await expect(page.locator('#roadmap-checks li.bad')).toHaveCount(0);
  await shot('fixed-and-added', { fullPage: true });
  check('a pursuit added under December, renamed, with a prerequisite I chose, keeps every check green',
    (await page.locator(`select[data-key="${key}"][data-field="after"]`).inputValue()) === 'pa1', { key });
};

const guards = async (page, { check }) => {
  await page.getByRole('button', { name: '+ Add goal' }).click();
  check('+ Add goal adds a goal row', (await page.locator('tr.rm-goal').count()) === 3);
  await page.getByRole('button', { name: 'Remove New goal' }).click();
  await setField(page, 'goals', 'gb', 'weeklyBudgetHours', '0');
  const accept = page.locator('[data-action="rm-accept"]');
  check('an incomplete row blocks accept and names the goal in words', (await accept.isDisabled()) && /Complete the red rows/.test(await accept.textContent())
    && /Goal “4 blog posts” needs a weekly budget of 1-84h/.test(await text(page, '[data-check="shape"]')));
  check('while a row is incomplete the other checks say "not checked yet"', /Not checked yet/.test(await text(page, '[data-check="budget"]')));
  await page.getByRole('button', { name: 'Undo edit' }).click();
  await expect(page.getByRole('button', { name: 'Accept plan' })).toBeEnabled();
};

const acceptIt = async (page, { check }) => {
  await page.getByRole('button', { name: 'Accept plan' }).click();
  await expect(page).toHaveURL(/#plan$/);
  const [goals, ms, pursuits] = await Promise.all(['goals', 'milestones', 'pursuits'].map((c) => api(page, 'GET', `/api/data/${c}`)));
  const lab = pursuits.find((p) => p.title === 'Lab: IAM basics');
  const part1 = pursuits.find((p) => p.title === 'Course part 1');
  check('on disk: my budget, my moved hours and the added pursuit with its prerequisite', goals.find((g) => g.title === '4 blog posts')?.weeklyBudgetHours === 3
    && ms.find((m) => m.title === 'Practice exams')?.effortHours === 11 && lab?.prerequisites?.[0] === part1?.id && goals.find((g) => g.title === '4 blog posts')?.targetDate === '2027-01-31',
  { goals: goals.length, lab });
  const traces = await api(page, 'GET', '/api/traces');
  const first = traces.find((t) => t.job === 'roadmap.breakdown');
  const repair = traces.find((t) => t.job === 'roadmap.repair');
  check('the breakdown trace points at its repair; the repair has its own prompt version', first?.outcome?.repairedBy === repair?.id && repair?.promptVersion === 'breakdown-repair@2',
    { first: first?.outcome, repair: repair?.promptVersion });
};

const tick = async (page, { shot, check }) => {
  await page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: 'Goals' }).click();
  const box = page.locator('.goal-card .gc-ms').filter({ hasText: 'Course part 1' }).locator('input[type=checkbox]');
  await box.check();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/milestones')).find((m) => m.title === 'Course part 1')?.status).toBe('done');
  await page.reload();
  await shot('milestone-ticked', { fullPage: true });
  check('a ticked milestone is done on disk and stays ticked after reload', await page.locator('.goal-card .gc-ms.done').filter({ hasText: 'Course part 1' }).locator('input').isChecked());
  check('each goal card lists its months with hours', (await page.locator('.goal-card .gc-ms').count()) === 5);
};

test('J12b repair guard → options → my edits → add rows → accept → tick a milestone', async ({ page, evidence }) => {
  test.setTimeout(120_000);
  await seed(page);
  await breakdown(page, evidence);
  await fixIt(page, evidence);
  await guards(page, evidence);
  await acceptIt(page, evidence);
  await tick(page, evidence);
});
