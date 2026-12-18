// Real two-tab regressions for field-level grid retries and conflict draft ownership.
import { expect } from './evidence.mjs';

const mode = (page, value) => page.locator(`[data-action=reflect-mode][data-mode=${value}]`).click();
const field = (page, name) => page.locator(`[data-form=reflect-grid] [name=${name}]`);
const saveGrid = (page) => page.locator('[data-form=reflect-grid] button[type=submit]').click();
const record = (dir, read, date) => read(dir, 'reviews').find((r) => r.id === `day-${date}`);
const open = async (context, base, date, selectedMode) => {
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(`${date}T10:00:00+08:00`));
  await page.goto(`${base}/#review`);
  await page.locator('[data-action=review-kind][data-kind=day]').click();
  await mode(page, selectedMode);
  return page;
};
const standard = async (page) => {
  if (!await field(page, 'cellTitle').isVisible()) await page.locator('.jg-std summary').click();
};
const conflictRetry = async (page) => {
  const response = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/reviews/'));
  await saveGrid(page);
  expect((await response).status()).toBe(409);
  await expect(page.locator('.rf-alert')).toBeVisible();
  await page.locator('[data-action=reflect-retry]').click();
  await expect(page.locator('.rf-alert')).toBeHidden();
};

const gridScenario = async (context, base, dir, read, scenario) => {
  const { date, first, second, value, clear = false } = scenario;
  const a = await open(context, base, date, 'grid');
  await standard(a);
  await field(a, 'cellPrompt').fill('Untouched prompt');
  await field(a, 'text').fill('Initial answer');
  await saveGrid(a); await expect.poll(() => record(dir, read, date)?.rev).toBe(1);
  const b = await open(context, base, date, 'grid');
  await standard(a); await standard(b);
  const initialTitle = await field(a, 'cellTitle').inputValue();
  await field(a, first).fill(clear ? '' : value);
  await field(b, second).fill('B saved edit');
  await saveGrid(b);
  await expect.poll(() => record(dir, read, date)?.rev).toBe(2);
  await conflictRetry(a);
  await expect.poll(() => record(dir, read, date)?.rev).toBe(3);
  const result = await inspectGrid(a, dir, read, scenario, initialTitle);
  await a.close(); await b.close();
  return result;
};

const inspectGrid = async (a, dir, read, { date, first, second, value, clear }, initialTitle) => {
  await a.reload();
  await a.locator('[data-action=review-kind][data-kind=day]').click();
  await mode(a, 'grid'); await standard(a);
  const expectedTitle = first === 'cellTitle' ? value : second === 'cellTitle' ? 'B saved edit' : initialTitle;
  const expectedText = first === 'text' ? (clear ? '' : value) : 'B saved edit';
  const saved = record(dir, read, date).grid.cells.find((c) => c.id === 'c1');
  const actual = { title: await field(a, 'cellTitle').inputValue(), text: await field(a, 'text').inputValue(), prompt: await field(a, 'cellPrompt').inputValue() };
  return { date, ok: actual.title === expectedTitle && actual.text === expectedText && actual.prompt === 'Untouched prompt'
    && saved.title === expectedTitle && saved.text === expectedText && saved.prompt === 'Untouched prompt', actual, expectedTitle, expectedText };
};

export const checkGridFieldConflicts = async (context, base, dir, read, { check }) => {
  const scenarios = [
    { date: '2026-12-22', first: 'text', second: 'cellTitle', value: 'A wrote this answer' },
    { date: '2026-12-23', first: 'cellTitle', second: 'text', value: 'A custom heading' },
    { date: '2026-12-24', first: 'text', second: 'cellTitle', value: '', clear: true },
    { date: '2026-12-25', first: 'text', second: 'text', value: 'A explicitly retried answer' },
  ];
  const results = [];
  for (const scenario of scenarios) results.push(await gridScenario(context, base, dir, read, scenario));
  check('grid retry preserves disjoint fields in both orders, untouched prompt and deliberate clear; same-field edits require conflict (F2)', results.every((r) => r.ok), results);
};

export const checkDiscardDraftOwnership = async (context, base, dir, read, { check }) => {
  const date = '2026-12-28';
  const a = await open(context, base, date, 'quick');
  const b = await open(context, base, date, 'deep');
  await prepareOtherDrafts(a);
  await a.locator('[data-form=reflect-deep] [name=event]').fill('First tab event');
  await b.locator('[data-form=reflect-deep] [name=event]').fill('Second tab event');
  await b.locator('[data-form=reflect-deep] button[type=submit]').click();
  await expect.poll(() => record(dir, read, date)?.deep?.event).toBe('Second tab event');
  await a.locator('[data-form=reflect-deep] button[type=submit]').click();
  await expect(a.locator('.rf-alert')).toBeVisible();
  await a.locator('[data-action=reflect-discard]').click();
  await expect(a.locator('[data-form=reflect-deep] [name=event]')).toHaveValue('Second tab event');
  const result = await inspectOtherDrafts(a);
  await a.close(); await b.close();
  check('discarding Deep conflict preserves unrelated Quick, followup, grid cell and shared reminder drafts (F4)', result.ok, result);
};

const prepareOtherDrafts = async (a) => {
  await a.locator('[data-form=reflect] [name=wins]').fill('Other Quick draft');
  await mode(a, 'grid');
  await a.locator('[data-action=grid-select][data-cell=c8]').click();
  await field(a, 'text').fill('Other grid draft');
  await field(a, 'nextAction').fill('Other grid reminder draft');
  await field(a, 'remindTomorrow').check();
  await mode(a, 'deep');
  await a.locator('[data-form=reflect-followup] [name=note]').fill('Other followup draft');
};

const inspectOtherDrafts = async (a) => {
  const followup = await a.locator('[data-form=reflect-followup] [name=note]').inputValue();
  await mode(a, 'quick');
  const quick = await a.locator('[data-form=reflect] [name=wins]').inputValue();
  await mode(a, 'grid');
  await a.locator('[data-action=grid-select][data-cell=c8]').click();
  const grid = await field(a, 'text').inputValue();
  const reminder = await field(a, 'nextAction').inputValue();
  const checked = await field(a, 'remindTomorrow').isChecked();
  return { ok: quick === 'Other Quick draft' && followup === 'Other followup draft' && grid === 'Other grid draft'
    && reminder === 'Other grid reminder draft' && checked, quick, followup, grid, reminder, checked };
};

const inspectAfterGridDiscard = async (a) => {
  const latest = await field(a, 'text').inputValue();
  const reminder = await field(a, 'nextAction').inputValue();
  await a.locator('[data-action=grid-select][data-cell=c8]').click();
  const otherCell = await field(a, 'text').inputValue();
  await mode(a, 'deep');
  const deep = await a.locator('[data-form=reflect-deep] [name=event]').inputValue();
  const followup = await a.locator('[data-form=reflect-followup] [name=note]').inputValue();
  await mode(a, 'quick');
  const quick = await a.locator('[data-form=reflect] [name=wins]').inputValue();
  return { latest, reminder, otherCell, deep, followup, quick };
};

const discardGridConflict = async (a, b, dir, read) => {
  await a.locator('[data-form=reflect-deep] [name=event]').fill('Other Deep draft');
  await mode(a, 'grid');
  await a.locator('[data-action=grid-select][data-cell=c9]').click();
  await b.locator('[data-action=grid-select][data-cell=c9]').click();
  await field(a, 'text').fill('Conflicting cell draft');
  await field(b, 'text').fill('Latest remote grid answer');
  await saveGrid(b);
  await expect.poll(() => record(dir, read, '2026-12-28')?.grid?.cells?.[8]?.text).toBe('Latest remote grid answer');
  await saveGrid(a);
  await expect(a.locator('.rf-alert')).toBeVisible();
  await a.locator('[data-action=reflect-discard]').click();
  await expect(a.locator('.rf-alert')).toBeHidden();
};

export const checkDiscardGridOwnership = async (context, base, dir, read, { check }) => {
  const a = await open(context, base, '2026-12-28', 'quick');
  const b = await open(context, base, '2026-12-28', 'grid');
  const baselineReminder = await field(b, 'nextAction').inputValue();
  await prepareOtherDrafts(a);
  await discardGridConflict(a, b, dir, read);
  const actual = await inspectAfterGridDiscard(a);
  await a.close(); await b.close();
  check('discarding Grid conflict removes submitted cell and reminder drafts while preserving Deep, Quick, followup and another cell (F4)',
    actual.latest === 'Latest remote grid answer' && actual.reminder === baselineReminder && actual.otherCell === 'Other grid draft'
    && actual.deep === 'Other Deep draft' && actual.followup === 'Other followup draft' && actual.quick === 'Other Quick draft', actual);
};
