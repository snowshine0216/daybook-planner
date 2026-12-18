// J3: pursuits + a busy dinner → Arrange my week → every check green → accept → linked items on disk and in the Week view
// → undo removes them → arrange again and keep it. Trace: validator outcome, user outcome, validate + apply spans.
// Replay by default; E2E_LIVE=1 (keys loaded) runs the same journey against the live model.
import { test, expect } from './evidence.mjs';
import { validateSchedule, llmViolations } from '../../js/lib/schedule.js';
import { TODAY, NOW_HOUR, CAP, PURSUITS, ITEMS, input } from './replay/j3-arrange.source.mjs';

const api = (page, method, url, body, headers = {}) => page.evaluate(([m, u, b, h]) => fetch(u, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined })
  .then((r) => (m === 'GET' ? r.json() : r.status)), [method, url, body, headers]);
const planned = async (page) => (await api(page, 'GET', '/api/data/items')).filter((i) => i.planId);

const seed = async (page) => {
  await page.goto('/');
  await api(page, 'DELETE', '/api/data/items', null, { 'x-daybook-confirm': 'DELETE' });
  await api(page, 'DELETE', '/api/data/pursuits', null, { 'x-daybook-confirm': 'DELETE' });
  await api(page, 'DELETE', '/api/data/availability', null, { 'x-daybook-confirm': 'DELETE' }); // J10 saves free time
  await Promise.all([...PURSUITS.map((p) => api(page, 'PUT', `/api/data/pursuits/${p.id}`, p)), ...ITEMS.map((i) => api(page, 'PUT', `/api/data/items/${i.id}`, i))]);
  await page.goto('/#plan');
  await page.reload(); // the app loads data at start; a hash change alone would not show the seeded pursuits
};

const arrangeWeek = async (page, { shot, check }, label) => {
  await page.goto('/#plan');
  await page.locator('#plan-cap').fill(String(CAP));
  await page.locator('#plan-model').selectOption('deepseek-flash');
  await page.getByRole('button', { name: 'Arrange my week' }).click();
  await page.locator('#arrange-checks').waitFor({ timeout: 150_000 });
  await shot(label, { fullPage: true });
  const bad = await page.locator('#arrange-checks li.bad').allTextContents();
  check(`${label}: every check is green`, bad.length === 0, bad);
  return page.locator('.wp-block').count();
};

// The second accept is a double click: it must still write the plan once (T5 grade B2).
const acceptIt = async (page, { check }, n, dbl = false) => {
  const tag = dbl ? 'second accept: ' : '';
  const button = page.getByRole('button', { name: /^Add \d+ blocks? to my week$/ });
  await (dbl ? button.dblclick() : button.click());
  await expect.poll(async () => (await planned(page)).length).toBe(n);
  const items = await planned(page);
  const blocks = items.map(({ pursuitId, date, slot, hours }) => ({ pursuitId, date, slot, hours }));
  const placed = (id) => blocks.filter((b) => b.pursuitId === id).reduce((a, b) => a + b.hours, 0);
  const unscheduled = input.pursuits.map((p) => ({ pursuitId: p.id, hours: p.effortHours - placed(p.id) }));
  check(`${tag}accepted blocks are linked items (pursuitId, one planId)`, items.every((i) => PURSUITS.some((p) => p.id === i.pursuitId)) && new Set(items.map((i) => i.planId)).size === 1, items);
  const own = llmViolations(validateSchedule(input, { blocks, unscheduled }));
  check(`${tag}the stored blocks pass every hard rule (no overlap with dinner, cap, free time, deadlines, sessions, no giving up)`, own.length === 0, own);
  check(`${tag}nothing placed earlier today than the next hour`, blocks.filter((b) => b.date === TODAY).every((b) => b.slot > NOW_HOUR), blocks);
  const on18 = blocks.filter((b) => b.date === '2026-12-18').reduce((a, b) => a + b.hours, 0);
  check(`${tag}the block planned earlier on 12-18 counts toward the cap`, on18 + 2 <= CAP, { on18, earlier: 2, cap: CAP });
  await page.waitForTimeout(300);
  check(`${tag}one plan written, once`, (await planned(page)).length === n && new Set((await planned(page)).map((i) => i.planId)).size === 1, (await planned(page)).length);
  return items;
};

const undoIt = async (page, { check }) => {
  await page.locator('#toast .toast-undo').click();
  await expect.poll(async () => (await planned(page)).length).toBe(0);
  check('undo removes every accepted block', (await planned(page)).length === 0);
};

const traced = async (page, { check }) => {
  const traces = (await api(page, 'GET', '/api/traces')).filter((t) => t.job.startsWith('schedule.'));
  const accepted = traces.find((t) => t.outcome?.user?.action === 'accepted');
  check('the schedule call carries the validator outcome and my acceptance', Boolean(accepted?.outcome?.validator) && accepted.outcome.user.blocks > 0, accepted?.outcome);
  const spans = accepted ? await api(page, 'GET', `/api/traces/${accepted.traceId}/spans`) : [];
  check('validate and apply spans are recorded for that arrangement', ['schedule.validate', 'schedule.apply'].every((n) => spans.some((s) => s.name === n)), spans.map((s) => s.name));
};

// T7 re-grade NEW-3: the box once showed the default 3 after a reload while 6 was saved (a draft restore raced the load).
const savedCap = async (page) => (await api(page, 'GET', '/api/data/availability')).find((d) => d.id === 'daily-cap')?.hours;
const shownAfterReload = async (page) => {
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.locator('#plan-cap').waitFor();
  await page.waitForTimeout(150);
  return page.locator('#plan-cap').inputValue();
};
const capKept = async (page, { check }) => {
  await page.goto('/#plan');
  await page.locator('#plan-cap').fill('6');
  await page.locator('#plan-cap').press('Tab');
  await expect.poll(() => savedCap(page)).toBe(6);
  const shown = [await shownAfterReload(page), await shownAfterReload(page), await shownAfterReload(page), await shownAfterReload(page)];
  check('a changed "Max hours a day" is saved at once and shows after every reload on Plan', shown.every((v) => v === '6'), shown);
};

test('J3 arrange my week → accept → undo → keep', async ({ page, evidence }) => {
  test.setTimeout(360_000);
  await page.clock.setFixedTime(new Date(`${TODAY}T${String(NOW_HOUR).padStart(2, '0')}:00:00+08:00`));
  await seed(page);
  const n = await arrangeWeek(page, evidence, 'proposal');
  await acceptIt(page, evidence, n);
  await undoIt(page, evidence);
  const n2 = await arrangeWeek(page, evidence, 'proposal-again');
  const items = await acceptIt(page, evidence, n2, true);
  await page.goto('/#week');
  await expect(page.locator('[data-item]', { hasText: '(J3)' }).first()).toBeVisible();
  await evidence.shot('week-view');
  const inWeek = items.filter((i) => i.date <= '2026-12-20').length;
  evidence.check('the accepted blocks show in the Week view', (await page.locator('[data-item]', { hasText: '(J3)' }).count()) >= inWeek);
  await traced(page, evidence);
  await capKept(page, evidence);
});
