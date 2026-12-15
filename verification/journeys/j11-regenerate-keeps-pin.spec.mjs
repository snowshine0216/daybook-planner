// J11: move a block to a free hour (it becomes pinned) → Regenerate → the new proposal keeps that block exactly where I put
// it (asserted on the model's answer, the grid and the request sent to the model; replay j11-regenerate), every hard rule holds, and accepting stores it pinned.
// The accepted blocks are ordinary items: they still drag in the Week view.
import { test, expect } from './evidence.mjs';
import { api, seed, arrangeOnce, drag, cell, blocks, badChecks, freeSpot } from './plan-helpers.mjs';

const pinOne = async (page, { shot, check }) => {
  const [first] = await blocks(page);
  const spot = await freeSpot(page, first.hours, first.date);
  check('there is a free spot to move a block to', Boolean(spot), spot);
  await drag(page, page.locator('.wp-block').first(), cell(page, spot.date, spot.slot));
  const pin = { pursuitId: first.pursuitId, date: spot.date, slot: spot.slot, hours: first.hours };
  await expect.poll(async () => (await blocks(page)).some((b) => b.pinned && b.date === pin.date && b.slot === pin.slot)).toBe(true);
  await shot('pinned');
  check('the moved block is pinned and every check stays green', (await badChecks(page)).length === 0, await badChecks(page));
  return pin;
};

const regenerate = async (page, { shot, check }, pin) => {
  await arrangeOnce(page, 'Regenerate (keeps 1 pinned)');
  await shot('regenerated');
  const kept = (await blocks(page)).filter((b) => b.pinned).map(({ pursuitId, date, slot, hours }) => ({ pursuitId, date, slot, hours }));
  check('after Regenerate the pinned block is exactly where I put it', JSON.stringify(kept) === JSON.stringify([pin]), kept);
  check('every check is green on the regenerated proposal', (await badChecks(page)).length === 0, await badChecks(page));
  const traces = (await api(page, 'GET', '/api/traces')).filter((t) => t.job === 'schedule.propose');
  const sent = JSON.parse(traces.at(-1).request.messages[1].content);
  check('the model was sent my pin', JSON.stringify(sent.pins) === JSON.stringify([pin]), sent.pins);
  // On the model's own answer, not the grid: it kept the pin, and the plan was used as proposed (T6 grade N6).
  const answer = JSON.parse(traces.at(-1).response?.text ?? '{}');
  const same = (b) => b.pursuitId === pin.pursuitId && b.date === pin.date && b.slot === pin.slot && b.hours === pin.hours;
  check('the model\'s answer (result.proposal) itself contains my pinned block', (answer.blocks ?? []).some(same), answer.blocks);
  check('the regenerated plan was used as proposed (no repair, no fallback)', (await page.locator('#arrange-source').textContent()).includes('used as proposed'),
    await page.locator('#arrange-source').textContent());
  check('the earlier proposal is recorded as "regenerated"', traces.some((t) => t.outcome?.user?.action === 'regenerated'));
};

const acceptAndDragInWeek = async (page, { shot, check }, pin) => {
  await page.getByRole('button', { name: /^Add \d+ blocks? to my week$/ }).click();
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).filter((i) => i.planId).length).toBeGreaterThan(0);
  const items = (await api(page, 'GET', '/api/data/items')).filter((i) => i.planId);
  const stored = items.find((i) => i.pinned);
  check('the pinned block is stored as a pinned, linked item at my time', stored && stored.date === pin.date && stored.slot === pin.slot && stored.pursuitId === pin.pursuitId, stored);
  await page.goto('/#week');
  const card = page.locator(`[data-item="${stored.id}"]`);
  await card.waitFor();
  const target = await page.locator('.wcol[data-drop="day"]').evaluateAll((cols, d) => cols.map((c) => c.dataset.date).find((x) => x !== d && x > '2026-12-16'), stored.date);
  await drag(page, card, page.locator(`.wcol[data-date="${target}"]`));
  await expect.poll(async () => (await api(page, 'GET', '/api/data/items')).find((i) => i.id === stored.id)?.date).toBe(target);
  await shot('week-dragged');
  check('an accepted block still drags to another day in the Week view', true, target);
};

test('J11 regenerate keeps my pinned block', async ({ page, evidence }) => {
  test.setTimeout(300_000);
  await seed(page);
  await arrangeOnce(page);
  const pin = await pinOne(page, evidence);
  await regenerate(page, evidence, pin);
  await acceptAndDragInWeek(page, evidence, pin);
});
