// J0: add a task → drag it to another hour → defer it with a reason. Checks the stored data (server API), not just the DOM.
import { test, expect } from './evidence.mjs';

const TITLE = 'Write the T0 journey';
const itemNamed = (page) => page.evaluate((t) => fetch('/api/data/items').then((r) => r.json()).then((l) => l.find((i) => i.title === t)), TITLE);
const nextDay = (key) => new Date(Date.parse(`${key}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const center = async (loc) => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

// Proactive briefs are switched off here, as a user can in Settings: their card would land above the timeline while this
// journey drags by coordinates. J7 and J8 test briefs.
const addTask = async (page, { shot, check }) => {
  await page.request.put('/api/data/settings/proactive', { data: { id: 'proactive', morning: false, evening: false, weekly: false } });
  await page.goto('/#day');
  await page.locator('#qa-title').fill(`${TITLE} @14 #work`);
  await page.locator('#quick-add button[type=submit]').click();
  await page.locator('[data-item]', { hasText: TITLE }).waitFor();
  await expect.poll(async () => (await itemNamed(page))?.slot).toBe(14);
  await shot('added');
  const added = await itemNamed(page);
  check('task stored at 14:00 in work', added?.slot === 14 && added?.category === 'work' && added?.status === 'open', added);
};

const dragTo16 = async (page, { shot, check }) => {
  const [x, y] = await center(page.locator('[data-item]', { hasText: TITLE }).locator('.grip'));
  const [tx, ty] = await center(page.locator('[data-drop="slot"][data-slot="16"]'));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(tx, ty, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await itemNamed(page))?.slot).toBe(16);
  await shot('dragged');
  check('drag moved the task to 16:00', (await itemNamed(page))?.slot === 16);
};

const deferIt = async (page, { shot, check }) => {
  const card = page.locator('[data-item]', { hasText: TITLE });
  await card.locator('[data-action=defer]').click();
  await page.locator('#df-reason').fill('Low energy');
  const before = await itemNamed(page);
  await shot('defer-dialog');
  await page.locator('#defer-form button[type=submit]').click();
  await expect.poll(async () => (await itemNamed(page))?.defers?.length).toBe(1);
  await shot('deferred');
  const d = await itemNamed(page);
  check('defer moved it to the next day, kept the hour, recorded the reason', d.date === nextDay(before.date) && d.slot === 16 && d.defers[0].reason === 'Low energy', d);
  check("the task left today's Day view", (await card.count()) === 0);
};

test('J0 add, drag and defer a task', async ({ page, evidence }) => {
  await addTask(page, evidence);
  await dragTo16(page, evidence);
  await deferIt(page, evidence);
});
