import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';

const periods = ['day', 'week', 'month'];
const file = join(process.env.DAYBOOK_DATA_DIR, 'reviews.json');
const saved = () => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
const fields = kind => ({ wins: 'Library-' + kind, blockers: 'Weather-' + kind, focus: 'Reading-' + kind });
const choose = (page, kind) => page.locator('[data-action=review-kind][data-kind=' + kind + ']').click();
const input = (page, name) => page.locator('.rv-reflect [name=' + name + ']');

const reflect = async (page, kind, { shot, check }) => {
  await choose(page, kind);
  for (const [name, value] of Object.entries(fields(kind))) await input(page, name).fill(value);
  await shot(kind + '-form', { fullPage: true });
  await page.getByRole('button', { name: 'Save reflection' }).click();
  await expect.poll(() => saved().find(r => r.kind === kind)).toMatchObject(fields(kind));
  check(kind + ' saved independently', saved().filter(r => r.kind === kind).length === 1);
};

test('J18 Review persists each period and Recall opens the matching day', async ({ page, evidence }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T05:30:00+08:00'));
  await page.goto('/#review');
  for (const kind of periods) await reflect(page, kind, evidence);
  await page.reload();
  for (const kind of periods) {
    await choose(page, kind);
    for (const [name, value] of Object.entries(fields(kind))) await expect(input(page, name)).toHaveValue(value);
  }
  evidence.check('three saved periods survive reload', new Set(saved().map(r => r.id)).size === 3, saved());
  await page.locator('#recall-q').fill('Library-day');
  const hit = page.locator('.rv-recall .hit');
  await expect(hit).toHaveCount(1);
  await expect(hit).toHaveAttribute('data-date', '2026-12-16');
  await evidence.shot('recall', { fullPage: true });
  await hit.click();
  await expect(page.locator('[data-view=day]')).toHaveAttribute('aria-selected', 'true');
  evidence.check('matching day opened', (await page.locator('#period-label').innerText()).includes('16'));
});
