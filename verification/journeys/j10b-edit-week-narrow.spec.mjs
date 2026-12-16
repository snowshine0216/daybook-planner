// J10b (T6 grade B1, S1, S3, S5): the grid is editable at laptop and phone widths and by keyboard alone, and drops that make
// no sense (the Inbox, a past hour) change nothing.
import { test, expect } from './evidence.mjs';
import { seed, arrangeOnce, drag, blocks, badChecks } from './plan-helpers.mjs';

// The ✕ of a 1 h block is the element under its own centre (nothing clips it), and clicking it removes that block.
const removeAtWidth = async (page, { shot, check }, width) => {
  await page.setViewportSize({ width, height: 900 });
  await page.getByRole('button', { name: 'Add / remove' }).click();
  const n = (await blocks(page)).length;
  const i = (await blocks(page)).findIndex((b) => b.hours === 1);
  const x = page.locator('.wp-block').nth(i).getByRole('button', { name: 'Remove this block' });
  await x.scrollIntoViewIfNeeded();
  const hit = await x.evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el; });
  await shot(`add-mode-${width}`);
  await x.click();
  await expect(page.locator('.wp-block')).toHaveCount(n - 1);
  check(`at ${width}px the ✕ of a 1 h block is on top and a click removes the block`, hit, { width, i });
  await page.getByRole('button', { name: 'Undo edit' }).click();
  await expect(page.locator('.wp-block')).toHaveCount(n);
};

const keyboardMove = async (page, { check }) => {
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  const before = (await blocks(page))[0];
  await page.locator('.wp-block').first().focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await blocks(page))[0].slot).toBe(before.slot + 1);
  await expect.poll(() => page.evaluate(() => document.activeElement?.dataset.i)).toBe('0');
  const focused = await page.evaluate(() => document.activeElement?.dataset.i);
  check('ArrowDown on a focused block moves it an hour later, and focus stays on it', focused === '0', { before, focused });
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await blocks(page))[0].slot).toBe(before.slot);
  check('ArrowUp moves it back', (await badChecks(page)).length === 0, await badChecks(page));
};

const keyboardAdd = async (page, { check }) => {
  await page.getByRole('button', { name: 'Add / remove' }).click();
  const n = (await blocks(page)).length;
  await page.locator('.wpc[tabindex="0"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wp-block')).toHaveCount(n + 1);
  check('in Add / remove mode, arrows pick a cell and Enter adds a block there', true);
  // Enter puts focus back on the cell in the next frame; wait for it, so it cannot land after the block's focus (flake, T14 run 024801Z).
  await expect(page.locator('.wpc[tabindex]:focus')).toHaveCount(1);
  await page.locator('.wp-block').last().focus();
  await expect(page.locator('.wp-block').last()).toBeFocused();
  await page.keyboard.press('Delete');
  await expect(page.locator('.wp-block')).toHaveCount(n);
  check('Delete on a focused block removes it', true);
};

const nonsenseDrops = async (page, { check }) => {
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  const before = await blocks(page);
  await page.locator('[data-drop="inbox"]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await drag(page, page.locator('.wp-block').first(), page.locator('[data-drop="inbox"]'));
  check('dropping a block on the Inbox changes nothing (no malformed pin)', JSON.stringify(await blocks(page)) === JSON.stringify(before)
    && !(await page.locator('#arrange-checks').textContent()).includes('malformed'));
  check('hours already past today are not drop targets', (await page.locator('.wpc.past[data-drop]').count()) === 0);
};

test('J10b narrow widths, keyboard, nonsense drops', async ({ page, evidence }) => {
  test.setTimeout(240_000);
  await seed(page);
  await arrangeOnce(page);
  for (const w of [1280, 1024, 390]) await removeAtWidth(page, evidence, w);
  await page.setViewportSize({ width: 1280, height: 900 });
  await keyboardMove(page, evidence);
  await keyboardAdd(page, evidence);
  await nonsenseDrops(page, evidence);
});
