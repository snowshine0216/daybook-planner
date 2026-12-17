// J12 (T7): paste a 2-goal roadmap (English + 中文) → Break it down (replay j12-breakdown) → the over-budget month is flagged
// (December running: 7h needs 3.1h/week of a 3h budget) → edit the pursuit to 6h → every check green → Accept plan →
// goals, milestones, pursuits, week targets and the roadmap are on disk → Plan arranges the next 7 days from the targets.
// The arrange request has no recording, so it ends in the rule-based fallback: still T5's checked path.
import { test, expect } from './evidence.mjs';
import { api } from './plan-helpers.mjs';
import { TODAY, NOW_HOUR } from './replay/j3-arrange.source.mjs';
import { ROADMAP } from './replay/j12-breakdown.source.mjs';

const CLEAR = ['items', 'pursuits', 'availability', 'goals', 'milestones', 'weekTargets', 'roadmaps'];
const seed = async (page) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T${String(NOW_HOUR).padStart(2, '0')}:00:00+08:00`));
  await page.goto('/');
  await Promise.all(CLEAR.map((c) => api(page, 'DELETE', `/api/data/${c}`, null, { 'x-daybook-confirm': 'DELETE' })));
  await page.goto('/#goals');
  await page.reload();
};

const breakdown = async (page, { shot, check }) => {
  await page.locator('[data-roadmap-text]').fill(ROADMAP);
  await page.locator('#roadmap-model').selectOption('deepseek-flash');
  await page.getByRole('button', { name: 'Break it down' }).click();
  await page.locator('#roadmap-checks').waitFor({ timeout: 150_000 });
  await shot('breakdown', { fullPage: true });
  const goals = await page.locator('tr.rm-goal').count();
  check('both goals are in the tree, with their months', goals === 2 && (await page.locator('tr.rm-ms').count()) === 5, { goals });
  const bad = await page.locator('#roadmap-checks li.bad').evaluateAll((els) => els.map((e) => [e.dataset.check, e.textContent]));
  check('the over-budget month is flagged: budget check red, naming December running', bad.length === 1 && bad[0][0] === 'budget' && /2026-12/.test(bad[0][1]), bad);
  check('the flagged milestone row is marked over', (await page.locator('tr.rm-ms.over[data-milestone="m2-1"]').count()) === 1);
  check('the source line is honest: the repair round did not fix it', /did not fix every check/.test(await page.locator('#rm-source').textContent()),
    await page.locator('#rm-source').textContent());
  check('the accept button says how many problems remain', /Accept anyway \(1 problem\)/.test(await page.locator('[data-action="rm-accept"]').textContent()));
};

const fixIt = async (page, { shot, check }) => {
  const effort = page.locator('input[data-rm="pursuits"][data-key="p2-1"][data-field="effortHours"]');
  await effort.fill('6');
  await effort.press('Tab');
  await expect(page.locator('#roadmap-checks li.bad')).toHaveCount(0);
  await shot('fixed', { fullPage: true });
  check('after cutting December running to 6h every check is green', true);
  check('the edited row is pinned and the source says edited by you', (await page.locator('tr.rm-pursuit.pinned[data-pursuit="p2-1"]').count()) === 1
    && /edited by you/.test(await page.locator('#rm-source').textContent()));
  await page.getByRole('group', { name: 'Zoom' }).getByRole('button', { name: 'Week' }).click();
  const totals = await page.locator('[data-week-total]').evaluateAll((els) => els.map((e) => [e.dataset.weekTotal, e.textContent, e.classList.contains('over')]));
  await shot('week-zoom', { fullPage: true });
  check('Week zoom shows a target total per week, none over the free time', totals.length >= 6 && totals.every(([, , over]) => !over), totals);
};

const acceptIt = async (page, { shot, check }) => {
  await page.getByRole('button', { name: 'Accept plan' }).click();
  await expect(page).toHaveURL(/#plan$/);
  await expect(page.locator('#arrange-checks')).toBeVisible({ timeout: 150_000 });
  const [goals, ms, pursuits, targets, roadmaps] = await Promise.all(['goals', 'milestones', 'pursuits', 'weekTargets', 'roadmaps'].map((c) => api(page, 'GET', `/api/data/${c}`)));
  check('on disk: 2 outcome goals, 5 milestones, 4 pursuits, week targets and the roadmap text', goals.filter((g) => g.kind === 'outcome').length === 2
    && ms.length === 5 && pursuits.length === 4 && targets.length > 0 && roadmaps.length === 1 && roadmaps[0].text === ROADMAP,
  { goals: goals.length, ms: ms.length, pursuits: pursuits.length, targets: targets.length, roadmaps: roadmaps.length });
  const run = pursuits.find((p) => p.title.includes('每周跑'));
  check('pursuits link to their goal and milestone by id; the edit is kept (6h)', run?.effortHours === 6 && goals.some((g) => g.id === run.goalId) && ms.some((m) => m.id === run.milestoneId), run);
  const blocks = await page.locator('.wp-block').count();
  await shot('plan-next-7-days', { fullPage: true });
  check('Plan arranged the next 7 days from the new pursuits', blocks > 0 && (await page.locator('#arrange-checks li.bad').count()) === 0, { blocks });
};

const goalCards = async (page, { shot, check }) => {
  await page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: 'Goals' }).click();
  await expect(page.locator('.goal-card')).toHaveCount(2);
  await shot('goal-cards', { fullPage: true });
  check('Goals shows a card per goal with a pace tag and a burn-up', (await page.locator('.goal-card [data-pace]').count()) === 2 && (await page.locator('.goal-card svg.burnup').count()) === 2);
  const paces = await page.locator('.goal-card [data-pace]').evaluateAll((els) => els.map((e) => e.dataset.pace));
  check('goals accepted today are on track (nothing expected yet on day one)', paces.every((p) => p === 'on_track'), paces);
};

test('J12 roadmap → flagged month → edit → green → accept → next 7 days', async ({ page, evidence }) => {
  test.setTimeout(300_000);
  await seed(page);
  await breakdown(page, evidence);
  await fixIt(page, evidence);
  await acceptIt(page, evidence);
  await goalCards(page, evidence);
});
