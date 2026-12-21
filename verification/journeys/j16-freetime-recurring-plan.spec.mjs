// J16: configure Free Time (HH:MM + date range + visible hours) in Settings & Plan BEFORE Arrange, then intake + arrange
// Snow's mixed deadline video + daily 30m/15m habits and verify every matching day is scheduled inside the saved windows.
import { test, expect } from './evidence.mjs';
import { addDays, todayKey } from '../../js/lib/dates.js';

const HOLIDAY_FROM = addDays(todayKey(), 2);
const HOLIDAY_TO = addDays(todayKey(), 3);
const HORIZON_END = addDays(todayKey(), 6);
const VIDEO_DEADLINE = '2027-12-31';

const api = (page, method, url, body, headers = {}) => page.evaluate(([m, u, b, h]) => fetch(u, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined })
  .then((r) => (m === 'GET' ? r.json() : r.status)), [method, url, body, headers]);

const reset = async (page) => {
  await page.goto('/');
  await page.request.put('/api/data/settings/proactive', { data: { id: 'proactive', morning: false, evening: false, weekly: false } });
  for (const col of ['items', 'pursuits', 'availability', 'recurrences']) {
    await api(page, 'DELETE', `/api/data/${col}`, null, { 'x-daybook-confirm': 'DELETE' });
  }
  await api(page, 'DELETE', '/api/data/settings/display', null);
};

const saveDefaultFreeTime = async (page, { shot }) => {
  await page.goto('/#settings');
  await page.reload();
  const form = page.locator('[data-form="free-time-save"]');
  await form.locator('[name="day.1"]').fill('07:30-08:30, 19:00-22:00');
  await form.locator('[data-action="ft-copy-weekdays"]').click();
  await form.locator('[name="day.6"]').fill('09:00-12:00');
  await form.locator('[data-action="ft-copy-weekend"]').click();
  await form.locator('[name="cap"]').fill('4');
  await form.locator('[name="dayStartHour"]').selectOption('7');
  await form.locator('[name="dayEndHour"]').selectOption('23');
  await form.locator('button[type="submit"]').click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/availability')).find((d) => d.id === 'availability')?.byDay?.[1]?.[0]?.[0]).toBe('07:30');
  await shot('settings-freetime-saved');
};

const saveHolidayRangeAndCheckDay = async (page, { shot, check }) => {
  const form = page.locator('[data-form="free-time-save"]');
  await form.locator('[name="scope"]').selectOption('range');
  await form.locator('[name="from"]').fill(HOLIDAY_FROM);
  await form.locator('[name="to"]').fill(HOLIDAY_TO);
  await form.locator('[name="label"]').fill('Holiday');
  await form.locator('[name="day.1"]').fill('10:00-12:00');
  await form.locator('[data-action="ft-copy-weekdays"]').click();
  await form.locator('button[type="submit"]').click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/availability')).find((d) => d.id === 'availability')?.ranges?.length).toBe(1);
  await shot('settings-holiday-range');
  const avail = (await api(page, 'GET', '/api/data/availability')).find((d) => d.id === 'availability');
  const display = (await api(page, 'GET', '/api/data/settings')).find((d) => d.id === 'display');
  check('Settings saved HH:MM weekly template and Holiday date range', avail?.byDay?.[1]?.[0]?.[0] === '07:30' && avail?.ranges?.[0]?.label === 'Holiday', avail);
  check('Settings saved visible timeline hours 07:00-23:00', display?.dayStartHour === 7 && display?.dayEndHour === 23, display);
};

const editSavedHolidayRange = async (page, { shot, check }) => {
  const form = page.locator('[data-form="free-time-save"]');
  await form.locator('.ft-range-open').first().click();
  await form.locator('.ft-editing-bar').waitFor();
  const vals = { from: await form.locator('[name="from"]').inputValue(), label: await form.locator('[name="label"]').inputValue(), mon: await form.locator('[name="day.1"]').inputValue() };
  check('clicking saved date range in Settings loads its span and hours', vals.from === HOLIDAY_FROM && vals.label === 'Holiday' && vals.mon.includes('10:00'), vals);
  await shot('settings-holiday-editing');
  await form.locator('[name="day.6"]').fill('10:00-11:30');
  await form.locator('button[type="submit"]').click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/availability')).find((d) => d.id === 'availability')?.ranges?.[0]?.byDay?.[6]?.[0]?.[1]).toBe('11:30');
  const avail = (await api(page, 'GET', '/api/data/availability')).find((d) => d.id === 'availability');
  check('editing saved date range updates it in place without duplicates', avail?.ranges?.length === 1 && avail.ranges[0].byDay[6][0][1] === '11:30', avail?.ranges);
  await page.goto('/#day');
  const firstHour = await page.locator('.timeline .hour').first().textContent();
  check('Day view respects configured visible start hour 07:00', firstHour === '07:00', firstHour);
};

const intakeRecurring = async (page, { shot, check }) => {
  await page.goto('/#plan');
  await page.locator('[data-intake-text]').fill(`1. Finish watching https://www.youtube.com/watch?v=7_kbBlaCQ9k by ${VIDEO_DEADLINE}\n2. Every day read 《万万没想到》 30 min\n3. 每日百词斩`);
  await page.locator('#intake-model').selectOption('deepseek-flash');
  await page.getByRole('button', { name: 'Understand' }).click();
  await page.locator('#intake-drafts').waitFor();
  const warnings = await page.locator('#intake-drafts .warnings li').count();
  check('recurring daily habits produce zero deadline warnings in intake', warnings === 0, { warnings });
  await shot('intake-recurring-drafts');
  await page.locator('#intake-drafts input[aria-label="Deadline"]').first().fill(HORIZON_END);
  await page.getByRole('button', { name: 'Save 3 pursuits' }).click();
  await page.locator('#plan-free-summary').waitFor();
  const summary = await page.locator('#plan-free-summary').textContent();
  check('Plan shows saved Free Time summary before Arrange', summary.includes('07:30–08:30'), summary);
  await page.locator('[data-action="plan-free-toggle"]').click();
  check('Plan Edit free time opens editor pre-arrange', await page.locator('#arrange [data-form="free-time-save"]').isVisible());
  await page.locator('#arrange .ft-range-open').first().click();
  check('clicking saved date range in Plan loads its hours into editor', (await page.locator('#arrange [name="day.1"]').inputValue()).includes('10:00'));
  await page.locator('[data-action="plan-free-toggle"]').click();
};

const arrangeAndVerifyDisk = async (page, { shot, check }) => {
  await page.locator('#plan-model').selectOption('deepseek-flash');
  await page.getByRole('button', { name: 'Arrange my week' }).click();
  await page.locator('#arrange-checks').waitFor();
  const bad = await page.locator('#arrange-checks li.bad').allTextContents();
  check('arranged week with recurring 30m/15m habits passes all checks', bad.length === 0, bad);
  check('proposal grid exposes 15-min drop cells (e.g. :15/:30/:45)', (await page.locator('.wpc[data-min$="15"], .wpc.wpc-sub').count()) > 0);
  await shot('arranged-recurring-week', { fullPage: true });
  await page.getByRole('button', { name: /^Add \d+ blocks? to my week$/ }).click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).length).toBeGreaterThanOrEqual(13);
  const items = await api(page, 'GET', '/api/data/items');
  const reads = items.filter((i) => i.title.includes('万万没想到'));
  const vocab = items.filter((i) => i.title.includes('百词斩'));
  const video = items.filter((i) => i.title.includes('7_kbBlaCQ9k'));
  check('daily reading placed on every matching day (6-7 days) at 30m each', reads.length >= 6 && new Set(reads.map((i) => i.date)).size === reads.length && reads.every((i) => i.durationMin === 30), reads.map((i) => [i.date, i.startMin, i.durationMin]));
  check('daily vocab placed on every matching day (6-7 days) at 15m each', vocab.length >= 6 && new Set(vocab.map((i) => i.date)).size === vocab.length && vocab.every((i) => i.durationMin === 15), vocab.map((i) => [i.date, i.startMin, i.durationMin]));
  check('one-off video scheduled for full 2h total', video.reduce((a, i) => a + i.hours, 0) === 2, video);
  const hol = items.filter((i) => i.date === HOLIDAY_FROM || i.date === HOLIDAY_TO);
  check('Holiday date range (10:00-12:00) respected on the saved holiday days', hol.length > 0 && hol.every((i) => i.startMin >= 600 && i.startMin + i.durationMin <= 720), hol.map((i) => [i.date, i.startMin, i.durationMin]));
};

const verifyReloadPersistence = async (page, { check }) => {
  const beforeCount = (await api(page, 'GET', '/api/data/items')).length;
  await page.reload();
  await page.goto('/#week');
  await page.locator('[data-item]').first().waitFor();
  const afterItems = await api(page, 'GET', '/api/data/items');
  const avail = (await api(page, 'GET', '/api/data/availability')).find((d) => d.id === 'availability');
  check('arranged occurrences and Holiday range persist across reload (C13)', afterItems.length === beforeCount && avail?.ranges?.length === 1 && avail.ranges[0].byDay[6][0][1] === '11:30', { beforeCount, afterCount: afterItems.length });
};

test('J16 Settings & Plan free time + date range + visible hours + recurring daily pursuits', async ({ page, evidence }) => {
  await reset(page);
  await saveDefaultFreeTime(page, evidence);
  await saveHolidayRangeAndCheckDay(page, evidence);
  await editSavedHolidayRange(page, evidence);
  await intakeRecurring(page, evidence);
  await arrangeAndVerifyDisk(page, evidence);
  await verifyReloadPersistence(page, evidence);
});
