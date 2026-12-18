// Helper browser checks for J20: F2 refreshed stale-tab merge, F4 cell/date isolation, and F5 cross-template preservation.
import { expect } from './evidence.mjs';

export const composeChinese = async (locator, text) => {
  await locator.focus();
  await locator.evaluate((el, t) => {
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
    el.value = t;
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: t }));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, text);
};

const verifyGridDrafts = async (page) => {
  await page.locator('[data-action=review-kind][data-kind=day]').click();
  await page.locator('[data-action=reflect-mode][data-mode=grid]').click();
  await page.locator('[data-action=grid-select][data-cell=c3]').click();
  await page.locator('[data-form=reflect-grid] [name=text]').fill('C3 临时未保存草稿');
  await page.locator('[data-action=grid-select][data-cell=c4]').click();
  await expect(page.locator('[data-form=reflect-grid] [name=text]')).toHaveValue('');
  await page.locator('[data-action=grid-select][data-cell=c3]').click();
  const keptAfterCell = await page.locator('[data-form=reflect-grid] [name=text]').inputValue();
  await page.locator('[data-nav="1"]').click();
  const nextDateVal = await page.locator('[data-form=reflect-grid] [name=text]').inputValue();
  await page.locator('[data-nav="-1"]').click();
  const backDateVal = await page.locator('[data-form=reflect-grid] [name=text]').inputValue();
  return keptAfterCell === 'C3 临时未保存草稿' && nextDateVal === '' && backDateVal === 'C3 临时未保存草稿';
};

export const checkGridDraftIsolationAndCue = async (page, dir, read, { check }) => {
  const draftsOk = await verifyGridDrafts(page);
  await page.locator('[data-form=reflect-grid] [name=nextAction]').fill('九宫格跨模板保留动作');
  await page.locator('[data-form=reflect-grid] [name=remindTomorrow]').check();
  await page.locator('[data-form=reflect-grid] button[type=submit]').click();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.id === 'day-2026-12-18')?.experiment?.sourceMode).toBe('grid');
  await page.locator('[data-action=reflect-mode][data-mode=deep]').click();
  const deepDefaultChecked = await page.locator('[data-form=reflect-deep] [name=remindTomorrow]').isChecked();
  await page.locator('[data-form=reflect-deep] [name=event]').fill('仅写一件小事不覆盖九宫格提醒');
  await page.locator('[data-form=reflect-deep] button[type=submit]').click();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.id === 'day-2026-12-18')?.deep?.event).toBe('仅写一件小事不覆盖九宫格提醒');
  const expAfter = read(dir, 'reviews').find((r) => r.id === 'day-2026-12-18')?.experiment;
  check('grid drafts survive cell/date switches without cross-date leakage and Deep preserves Grid cue (F4/F5)',
    draftsOk && !deepDefaultChecked && expAfter?.sourceMode === 'grid' && expAfter?.text === '九宫格跨模板保留动作');
};

const openDeepTab = async (context, base, iso) => {
  const tab = await context.newPage();
  await tab.clock.setFixedTime(new Date(iso));
  await tab.goto(`${base}/#review`);
  await tab.locator('[data-action=review-kind][data-kind=day]').click();
  await tab.locator('[data-action=reflect-mode][data-mode=deep]').click();
  return tab;
};

const refreshAndMergeTabA = async (tabA, dir, read) => {
  const [resp] = await Promise.all([
    tabA.waitForResponse((r) => r.url().includes('/api/data/reviews') && r.request().method() === 'GET'),
    tabA.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))),
  ]);
  await expect(tabA.locator('[data-form=reflect-deep] [name=assumption]')).toHaveValue('TabB 已保存假设');
  await tabA.locator('[data-form=reflect-deep] button[type=submit]').click();
  await expect(tabA.locator('.rf-alert')).toBeVisible();
  const revDuringConflict = read(dir, 'reviews').find((r) => r.id === 'day-2026-12-20')?.rev;
  await tabA.locator('[data-action=reflect-retry]').click();
  await expect(tabA.locator('.rf-alert')).toBeHidden();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.id === 'day-2026-12-20')?.rev).toBe(2);
  return { status: resp.status(), revDuringConflict };
};

export const checkRefreshedStaleTabConflict = async (context, base, dir, read, { check }) => {
  const [tabA, tabB] = [await openDeepTab(context, base, '2026-12-20T10:00:00+08:00'), await openDeepTab(context, base, '2026-12-20T10:00:00+08:00')];
  await tabA.locator('[data-form=reflect-deep] [name=event]').fill('TabA 刷新前草稿事件');
  await tabB.locator('[data-form=reflect-deep] [name=assumption]').fill('TabB 已保存假设');
  await tabB.locator('[data-form=reflect-deep] [name=nextAction]').fill('TabB 明日实验');
  await tabB.locator('[data-form=reflect-deep] [name=remindTomorrow]').check();
  await tabB.locator('[data-form=reflect-deep] button[type=submit]').click();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.id === 'day-2026-12-20')?.rev).toBe(1);
  const { status, revDuringConflict } = await refreshAndMergeTabA(tabA, dir, read);
  const merged = read(dir, 'reviews').find((r) => r.id === 'day-2026-12-20');
  await tabA.close();
  await tabB.close();
  check('refreshed stale tab shows 409 conflict and merges disjoint Deep fields without erasing Tab B (F2)',
    status === 200 && revDuringConflict === 1
    && merged.deep.event === 'TabA 刷新前草稿事件' && merged.deep.assumption === 'TabB 已保存假设'
    && merged.deep.nextAction === 'TabB 明日实验' && merged.experiment?.text === 'TabB 明日实验');
};
