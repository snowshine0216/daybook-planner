import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { probeSeededCalendarOverflow } from './layout-checks.mjs';

const date = '2026-12-16';
const title = 'Monthly library visit';
const saved = () => JSON.parse(readFileSync(join(process.env.DAYBOOK_DATA_DIR, 'items.json'), 'utf8'))
  .find(item => item.title === title);

const editChip = async (page, { shot, check }) => {
  await page.locator('[data-view=month]').click();
  const cell = page.getByRole('grid', { name: 'Month calendar' }).locator('.mcell.today');
  await expect(cell).toHaveAttribute('data-date', date);
  await cell.getByText('Library return').click();
  await page.locator('#ed-title').fill(title);
  await shot('edit-calendar-task');
  await page.locator('#edit-form button[type=submit]').click();
  await expect.poll(saved).toMatchObject({ date, slot: 10 });
  await page.reload();
  await expect(cell.getByText(title)).toBeVisible();
  check('calendar edit kept the date and time on disk', saved().date === date && saved().slot === 10, saved());
  await shot('month');
};

const checkMobileCalendar = async (page, { shot, check }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const calendar = page.getByRole('grid', { name: 'Month calendar' });
  await calendar.scrollIntoViewIfNeeded();
  await expect(calendar).toBeInViewport({ ratio: 1 });
  const layout = await probeSeededCalendarOverflow(page, calendar);
  check('390x844 mobile calendar fits viewport and seeded 1200px overflow fails (C15)', layout.good.ok && !layout.bad.ok, layout);
  await shot('month-narrow');
};

test('J17 Month edits a task and opens the matching Day', async ({ page, evidence }) => {
  await page.clock.setFixedTime(new Date(date + 'T05:30:00+08:00'));
  await page.goto('/#day');
  await page.locator('#qa-title').fill('Library return @10 #life');
  await page.locator('#quick-add button[type=submit]').click();
  await expect(page.locator('[data-item]', { hasText: 'Library return' })).toBeVisible();
  await editChip(page, evidence);
  await checkMobileCalendar(page, evidence);
  await page.locator('.mcell.today [data-action=open-day]').click();
  await expect(page.locator('[data-view=day]')).toHaveAttribute('aria-selected', 'true');
  const card = page.locator('[data-item]', { hasText: title });
  await expect(card).toBeVisible();
  evidence.check('Day opens the same saved record', await card.getAttribute('data-item') === saved().id);
  await evidence.shot('day-narrow', { fullPage: true });
});
