// J15: minute-level quick-add & edit dialog, 15-min drag snap, duplicate, Cmd/Ctrl+C & V copy-paste, and repeating task scopes.
import { test, expect } from './evidence.mjs';

const api = (page, method, url, body, headers = {}) => page.evaluate(([m, u, b, h]) => fetch(u, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined })
  .then((r) => (m === 'GET' ? r.json() : r.status)), [method, url, body, headers]);
const center = async (loc) => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const modKey = process.platform === 'darwin' ? 'Meta' : 'Control';

const reset = async (page) => {
  await page.goto('/');
  await page.request.put('/api/data/settings/proactive', { data: { id: 'proactive', morning: false, evening: false, weekly: false } });
  await api(page, 'DELETE', '/api/data/items', null, { 'x-daybook-confirm': 'DELETE' });
  await api(page, 'DELETE', '/api/data/recurrences', null, { 'x-daybook-confirm': 'DELETE' });
  await api(page, 'DELETE', '/api/data/settings/display', null);
  await page.goto('/#day');
  await page.reload();
};

const minuteQuickAddAndDrag = async (page, { shot, check }) => {
  await page.locator('#qa-title').fill('Read 30m @9:30-10:00 #growth');
  await page.locator('#quick-add button[type=submit]').click();
  await page.locator('[data-item]', { hasText: 'Read 30m' }).waitFor();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).length).toBe(1);
  const [added] = await api(page, 'GET', '/api/data/items');
  check('quick-add stores exact 09:30 and 30m duration', added.startMin === 570 && added.durationMin === 30 && added.hours === 0.5, added);
  await shot('minute-added');

  const [x, y] = await center(page.locator('[data-item]', { hasText: 'Read 30m' }).locator('.grip'));
  const [tx, ty] = await center(page.locator('[data-drop="slot"][data-min="615"]'));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(tx, ty, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items'))[0]?.startMin).toBe(615);
  const [moved] = await api(page, 'GET', '/api/data/items');
  check('15-min drag snaps task to 10:15', moved.startMin === 615 && moved.durationMin === 30, moved);
};

const resize15m = async (page, { check }) => {
  const [rx, ry] = await center(page.locator('[data-item]', { hasText: 'Read 30m' }).locator('[data-resize]'));
  const [rtx, rty] = await center(page.locator('[data-drop="slot"][data-min="645"]'));
  await page.mouse.move(rx, ry);
  await page.mouse.down();
  await page.mouse.move(rtx, rty, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items'))[0]?.durationMin).toBe(45);
  const [resized] = await api(page, 'GET', '/api/data/items');
  check('15-min bottom-edge resize changes duration to 45m', resized.durationMin === 45 && resized.hours === 0.75, resized);
};

const exactEdit = async (page, { shot, check }) => {
  await page.locator('[data-item]', { hasText: 'Read 30m' }).locator('.title').click();
  await page.locator('#ed-slot').fill('11:05');
  await page.locator('#ed-dur').fill('25');
  await page.locator('#edit-form button[type=submit]').click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items'))[0]?.durationMin).toBe(25);
  await page.reload();
  await page.locator('[data-item]', { hasText: 'Read 30m' }).waitFor();
  const [edited] = await api(page, 'GET', '/api/data/items');
  const shown = await page.locator('[data-item]', { hasText: 'Read 30m' }).getAttribute('data-item');
  check('edit dialog saves exact 11:05 and 25m and survives reload', edited.startMin === 665 && edited.durationMin === 25 && shown === edited.id, { edited, shown });
  await shot('exact-edited');
};

const duplicateAndCopyPaste = async (page, { check }) => {
  await page.locator('[data-item]', { hasText: 'Read 30m' }).locator('[data-action="duplicate"]').click({ force: true });
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).length).toBe(2);
  check('duplicate button creates an independent open copy', (await api(page, 'GET', '/api/data/items')).length === 2);
  await page.locator('#toast .toast-undo').click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).length).toBe(1);

  await page.locator('[data-item]', { hasText: 'Read 30m' }).focus();
  await page.keyboard.press(`${modKey}+c`);
  await page.locator('[data-nav="1"]').click();
  await page.keyboard.press(`${modKey}+v`);
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).length).toBe(2);
  const pair = await api(page, 'GET', '/api/data/items');
  check('Cmd/Ctrl+C and V paste an open copy on the next day', new Set(pair.map((i) => i.date)).size === 2, pair.map((i) => i.date));
};

const createDailyRepeat = async (page, { shot, check }) => {
  await page.locator('[data-nav="-1"]').click();
  await page.locator('[data-item]', { hasText: 'Read 30m' }).first().locator('.title').click();
  await page.locator('#ed-repeat').selectOption('daily');
  await page.locator('#edit-form button[type=submit]').click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/recurrences')).length).toBe(1);
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).filter((i) => i.seriesId).length).toBeGreaterThan(10);
  const list = (await api(page, 'GET', '/api/data/items')).filter((i) => i.seriesId).sort((a, b) => a.date.localeCompare(b.date));
  check('daily repeat saves series and materializes future instances', list.length > 10, { count: list.length });
  await shot('repeat-created');
  return list[0].date;
};

const deleteOneOccurrence = async (page, { check }) => {
  await page.locator('[data-nav="1"]').click();
  await page.locator('[data-item]', { hasText: 'Read 30m' }).filter({ hasText: '↻' }).first().locator('.title').click();
  await page.locator('#ed-scope-one').check();
  await page.locator('#ed-delete').click();
  await page.locator('#ed-delete').click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/recurrences'))[0]?.exceptions?.length).toBe(1);
  check('deleting "this occurrence only" records exception date', (await api(page, 'GET', '/api/data/recurrences'))[0].exceptions.length === 1);
};

const editFutureAndReload = async (page, firstDate, { check }) => {
  await page.locator('[data-nav="1"]').click();
  await page.locator('[data-item]', { hasText: 'Read 30m' }).first().locator('.title').click();
  await page.locator('#ed-title').fill('Read updated');
  await page.locator('#ed-scope-future').check();
  await page.locator('#edit-form button[type=submit]').click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).some((i) => i.title === 'Read updated')).toBe(true);
  await page.reload();
  await page.locator('[data-item]', { hasText: 'Read 30m' }).first().waitFor();
  await page.locator('[data-nav="1"]').click();
  await page.locator('[data-nav="1"]').click();
  await page.locator('[data-item]', { hasText: 'Read updated' }).first().waitFor();
  const after = await api(page, 'GET', '/api/data/items');
  const oldKept = after.some((i) => i.date === firstDate && i.title === 'Read 30m');
  const futUpdated = after.filter((i) => i.title === 'Read updated').length > 5;
  check('editing "this and future" preserves past title and updates future occurrences after reload', oldKept && futUpdated, { oldKept, futUpdated });
};

const dateNavigation = async (page, { shot }) => {
  const center = page.locator('[data-nav="0"]');
  await expect(center).toHaveText('Today');
  for (const [step, width] of [[-1, 1440], [1, 390]]) {
    await page.setViewportSize({ width, height: 900 });
    const expected = await page.evaluate((offset) => {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    }, step);
    await page.locator(`[data-nav="${step}"]`).click();
    await expect(center).toHaveText(expected);
    await shot(`date-${width}`);
    await center.click();
    await expect(center).toHaveText('Today');
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
};

test('J15 minute slots, 15m drag, duplicate, copy/paste and repeating tasks', async ({ page, evidence }) => {
  await reset(page);
  await dateNavigation(page, evidence);
  await minuteQuickAddAndDrag(page, evidence);
  await resize15m(page, evidence);
  await exactEdit(page, evidence);
  await duplicateAndCopyPaste(page, evidence);
  const firstDate = await createDailyRepeat(page, evidence);
  await deleteOneOccurrence(page, evidence);
  await editFutureAndReload(page, firstDate, evidence);
});
