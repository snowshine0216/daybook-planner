// J10: edit the proposed week by hand. Drag a block onto the busy dinner → the overlap check turns red (the user's pin, not
// the model's fault) → drag it back → every check green. Remove and add a block, undo; mark an hour not free → the
// free-time check reacts → keep it for this week → the override is on disk. Accept: hand-edited blocks stay pinned items.
import { test, expect } from './evidence.mjs';
import { api, seed, arrangeOnce, drag, cell, blocks, badChecks } from './plan-helpers.mjs';
import { ITEMS } from './replay/j3-arrange.source.mjs';

const DINNER = ITEMS[0];

const dragOntoDinner = async (page, { shot, check }) => {
  const [first] = await blocks(page);
  await drag(page, page.locator('.wp-block').first(), cell(page, DINNER.date, DINNER.slot));
  await expect(page.locator('#arrange-checks li[data-check="busy"]')).toHaveClass(/bad/);
  await shot('on-dinner');
  const moved = (await blocks(page)).find((b) => b.date === DINNER.date && b.slot === DINNER.slot);
  check('the dragged block sits on the dinner, pinned and marked red', moved?.pinned && (await page.locator('.wp-block.bad').count()) >= 1, moved);
  const red = await page.locator('#arrange-checks li.bad').evaluateAll((els) => els.map((e) => [e.dataset.check, e.classList.contains('yours')]));
  check('the overlap check is red, and every red check is marked as coming from my edit', red.some(([id]) => id === 'busy') && red.every(([, yours]) => yours), red);
  check('the accept button now says "Add anyway" with the warning count', /^Add anyway: \d+ blocks? to my week \(\d+ warnings?\)$/.test(await page.locator('[data-action="arrange-accept"]').textContent()));
  return first;
};

const dragBack = async (page, { shot, check }, first) => {
  const i = (await blocks(page)).findIndex((b) => b.date === DINNER.date && b.slot === DINNER.slot);
  await drag(page, page.locator('.wp-block').nth(i), cell(page, first.date, first.slot));
  await expect(page.locator('#arrange-checks li.bad')).toHaveCount(0);
  await shot('back-green');
  check('dragged back to where it was: every check green again', (await badChecks(page)).length === 0, await badChecks(page));
};

const removeAddUndo = async (page, { check }) => {
  await page.getByRole('button', { name: 'Add / remove' }).click();
  const n = (await blocks(page)).length;
  await page.locator('.wp-block').last().getByRole('button', { name: 'Remove this block' }).click();
  await expect(page.locator('.wp-block')).toHaveCount(n - 1);
  check('removing a block is reported as left out by me, not as the model giving up on effort',
    (await page.locator('#arrange-short').textContent())?.includes('left out by you'));
  await page.getByRole('button', { name: 'Undo edit' }).click();
  await expect(page.locator('.wp-block')).toHaveCount(n);
  check('undo brings the block back', (await blocks(page)).length === n);
};

const freeTime = async (page, { shot, check }) => {
  await page.getByRole('button', { name: 'Free time' }).click();
  const [b] = await blocks(page);
  await cell(page, b.date, b.slot).click({ force: true, position: { x: 2, y: 2 } });
  await expect(page.locator('#arrange-checks li[data-check="free"]')).toHaveClass(/bad/);
  await shot('free-time-changed');
  check('taking an hour out of free time under a block turns the free-time check red', (await badChecks(page)).includes('free'));
  await page.getByRole('button', { name: 'Keep for this week only' }).click();
  await expect(page.locator('#wp-free-save')).toHaveCount(0);
  const saved = await api(page, 'GET', '/api/data/availability');
  const hours = saved.find((d) => d.id === 'availability')?.overrides?.[b.date] ?? [];
  check('the one-week change is stored on disk as an override for that date', hours.length > 0 && !hours.some(([f, t]) => b.slot >= f && b.slot < t), saved);
  await page.getByRole('button', { name: 'Free time' }).click();
  await cell(page, b.date, b.slot).click({ force: true, position: { x: 2, y: 2 } });
  await expect(page.locator('#arrange-checks li.bad')).toHaveCount(0);
};

const acceptEdited = async (page, { check }) => {
  await page.getByRole('button', { name: /^Add \d+ blocks? to my week$/ }).click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).filter((i) => i.planId).length).toBeGreaterThan(0);
  const items = (await api(page, 'GET', '/api/data/items')).filter((i) => i.planId);
  check('the block I moved by hand is stored pinned; the others are not', items.filter((i) => i.pinned).length === 1, items.map((i) => [i.date, i.slot, i.pinned]));
  const t = (await api(page, 'GET', '/api/traces')).find((x) => x.outcome?.user?.action === 'accepted');
  check('the trace records that I edited the plan before accepting', t?.outcome.user.edited === true, t?.outcome);
};

test('J10 drag onto busy → violation → back → green; free time; accept', async ({ page, evidence }) => {
  test.setTimeout(240_000);
  await seed(page);
  await arrangeOnce(page);
  evidence.check('the proposal starts all green', (await badChecks(page)).length === 0, await badChecks(page));
  const first = await dragOntoDinner(page, evidence);
  await dragBack(page, evidence, first);
  await removeAddUndo(page, evidence);
  await freeTime(page, evidence);
  await acceptEdited(page, evidence);
});
