// Shared steps for the Plan journeys (J3, J10, J11): API calls from the page, seeding, pointer drags, the proposal grid.
import { expect } from './evidence.mjs';
import { TODAY, NOW_HOUR, CAP, PURSUITS, ITEMS } from './replay/j3-arrange.source.mjs';

export const api = (page, method, url, body, headers = {}) => page.evaluate(([m, u, b, h]) => fetch(u, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined })
  .then((r) => (m === 'GET' ? r.json() : r.status)), [method, url, body, headers]);

const CLEAR = ['items', 'pursuits', 'availability'];
export const seed = async (page) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T${String(NOW_HOUR).padStart(2, '0')}:00:00+08:00`));
  await page.goto('/');
  await Promise.all(CLEAR.map((c) => api(page, 'DELETE', `/api/data/${c}`, null, { 'x-daybook-confirm': 'DELETE' })));
  await Promise.all([...PURSUITS.map((p) => api(page, 'PUT', `/api/data/pursuits/${p.id}`, p)), ...ITEMS.map((i) => api(page, 'PUT', `/api/data/items/${i.id}`, i))]);
  await page.goto('/#plan');
  await page.reload(); // the app loads data at start; a hash change alone would not show the seeded pursuits
};

export const arrangeOnce = async (page, button = 'Arrange my week') => {
  await page.locator('#plan-cap').fill(String(CAP));
  await page.locator('#plan-model').selectOption('deepseek-flash');
  await page.getByRole('button', { name: button }).click();
  await expect(page.locator('#arrange-status')).toHaveText('', { timeout: 150_000 });
  await page.locator('#arrange-checks').waitFor();
  await page.locator('.wp-grid').evaluate((g) => g.scrollIntoView({ block: 'start' }));
};

// Pointer drag (the app's own drag code: pointerdown, move past the threshold, pointerup over the target).
// Both ends must be on screen: scroll the target in, then the source (the grid fits a 1000px viewport).
export const drag = async (page, from, to) => {
  await to.scrollIntoViewIfNeeded();
  await from.scrollIntoViewIfNeeded();
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  // Start in the middle (clear of the card's "Mark done" button and the block's ± buttons on the right).
  const x = a.x + a.width * 0.45;
  const y = a.y + Math.min(a.height / 2, 10);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 12, y + 12, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
};

export const cell = (page, date, slot) => page.locator(`.wpc[data-date="${date}"][data-slot="${slot}"]`);
export const blocks = (page) => page.locator('.wp-block').evaluateAll((els) => els.map((e) => ({
  pursuitId: e.dataset.pursuit, date: e.dataset.date, slot: Number(e.dataset.slot), hours: Number(e.dataset.hours), pinned: e.classList.contains('pinned') })));
export const badChecks = (page) => page.locator('#arrange-checks li.bad').evaluateAll((els) => els.map((e) => e.dataset.check));

// A free start hour for `hours` on a date other than `avoid`: inside free time, not past, clear of busy events and blocks,
// and within the daily cap, so the only rule a move there can touch is the user's own pin.
export const freeSpot = (page, hours, avoid) => page.evaluate(([h, skip, cap]) => {
  const hoursOf = (e) => Array.from({ length: Number(e.dataset.hours) }, (_, i) => `${e.dataset.date}@${Number(e.dataset.slot) + i}`);
  const free = new Set([...document.querySelectorAll('.wpc.free:not(.past)')].map((c) => `${c.dataset.date}@${c.dataset.slot}`));
  const taken = new Set([...document.querySelectorAll('.wp-block, .wp-busy')].flatMap(hoursOf));
  const load = (date) => [...document.querySelectorAll(`.wp-block[data-date="${date}"]`)].reduce((a, e) => a + Number(e.dataset.hours), 0);
  const withBusy = new Set([...document.querySelectorAll('.wp-busy')].map((e) => e.dataset.date)); // busy may hold planned hours
  const ok = ([date, slot]) => date !== skip && !withBusy.has(date) && load(date) + h <= cap
    && Array.from({ length: h }, (_, i) => `${date}@${slot + i}`).every((k) => free.has(k) && !taken.has(k));
  const spot = [...free].map((k) => k.split('@')).map(([d, s]) => [d, Number(s)]).find(ok);
  return spot ? { date: spot[0], slot: spot[1] } : null;
}, [hours, avoid, CAP]);
