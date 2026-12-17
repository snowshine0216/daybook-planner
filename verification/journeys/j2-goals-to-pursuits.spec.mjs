// J2: type 3 goals → Understand (recorded LLM answer, real gateway + trace) → check and edit the drafts → save.
// Asserts on stored data: 3 pursuits with kind / effort / deadline, every URL verbatim, the review written back to the trace.
import { test, expect } from './evidence.mjs';
import { TEXT, URLS, TODAY } from './replay/j2-intake.source.mjs';

const KINDS = ['book', 'course', 'video', 'skill', 'project', 'practice', 'other'];
const getJson = (page, url) => page.evaluate((u) => fetch(u).then((r) => r.json()), url);
const pursuits = (page) => getJson(page, '/api/data/pursuits');
const intakeTraces = async (page, seen) => (await getJson(page, '/api/traces')).filter((t) => t.job === 'intake.parse' && !seen.has(t.id));
const intakeTrace = async (page, seen) => (await intakeTraces(page, seen))[0];

// Each journey owns its starting state (J3/J10/J11 leave pursuits and items behind).
const clean = (page) => page.evaluate(() => Promise.all(['items', 'pursuits', 'availability']
  .map((c) => fetch(`/api/data/${c}`, { method: 'DELETE', headers: { 'x-daybook-confirm': 'DELETE' } }))));

const understand = async (page, seen, { shot, check }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00+08:00`));
  await page.goto('/');
  (await getJson(page, '/api/traces')).filter((t) => t.job === 'intake.parse').forEach((t) => seen.add(t.id));
  await clean(page);
  await page.goto('/#plan');
  await page.reload();
  await page.locator('[data-intake-text]').waitFor();
  await shot('plan-empty');
  await page.locator('[data-intake-text]').fill(TEXT);
  await page.locator('#intake-model').selectOption('deepseek-flash');
  await page.getByRole('button', { name: 'Understand' }).click();
  await expect(page.locator('#intake-drafts tbody tr')).toHaveCount(3);
  await shot('drafts');
  const links = await page.locator('#intake-drafts textarea[name$=".resources"]').evaluateAll((els) => els.map((e) => e.value));
  check('3 drafts, each with its URL copied verbatim', JSON.stringify(links) === JSON.stringify(URLS), links);
  check('no warnings on a clean answer', (await page.locator('#intake-drafts .warnings li').count()) === 0);
};

const editAndSave = async (page, { shot, check }) => {
  await page.locator('#dr-d1-effortHours').fill('10');
  await page.getByRole('button', { name: 'Save 3 pursuits' }).click();
  await expect(page.locator('#pursuit-table tbody tr')).toHaveCount(3);
  await expect(page.locator('#intake-drafts')).toHaveCount(0);
  await shot('saved');
  check('the draft form closes after saving', (await page.locator('#intake-drafts').count()) === 0);
  const list = await pursuits(page);
  const owner = (u) => list.filter((p) => p.resources.includes(u)).map((p) => p.title);
  check('3 pursuits stored with kind, effort and a real deadline', list.length === 3
    && list.every((p) => KINDS.includes(p.kind) && p.effortHours >= 1 && /^2026-12-\d\d$/.test(p.deadline)), list);
  check('every URL stored verbatim in exactly one pursuit', URLS.every((u) => owner(u).length === 1), URLS.map(owner));
  check('my edit (DDIA effort 10h) was saved', list.find((p) => p.resources.includes(URLS[0]))?.effortHours === 10);
};

const traced = async (page, seen, { check }) => {
  await expect.poll(async () => (await intakeTrace(page, seen))?.outcome?.user?.action).toBe('saved');
  const t = await intakeTrace(page, seen);
  check('the call is traced (replayed, status ok, prompt version)', t.status === 'ok' && /^replay:/.test(t.appVersion) && t.promptVersion === 'intake@2', t.appVersion);
  check('the trace records my review: 3 saved, 1 edited (effort)', t.outcome.user.saved === 3 && t.outcome.user.edited === 1 && t.outcome.user.fields.effortHours === 1, t.outcome);
  const spans = await getJson(page, `/api/traces/${t.traceId}/spans`);
  check('a user-review span is linked to the call', spans.some((s) => s.name === 'intake.review' && s.parentId === t.id), spans);
};

const survivesReload = async (page, { shot, check }) => {
  await page.reload();
  await expect(page.locator('#pursuit-table tbody tr')).toHaveCount(3);
  await shot('after-reload');
  check('pursuits still listed after a reload', (await page.locator('#pursuit-table tbody tr').count()) === 3);
};

const editAndDelete = async (page, { shot, check }) => {
  const row = (text) => page.locator('#pursuit-table tbody tr', { hasText: text });
  await row('makemore').getByRole('button', { name: 'Edit' }).click();
  const form = page.locator('form[data-form="pursuit-save"]');
  await form.locator('input[name$=".deadline"]').fill('2026-12-21');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await pursuits(page)).find((p) => p.title.includes('makemore'))?.deadline).toBe('2026-12-21');
  check('editing a pursuit saves the new deadline', (await page.locator('form[data-form="pursuit-save"]').count()) === 0);
  const del = row('backtrader').getByRole('button', { name: 'Delete' });
  await del.click();
  await page.getByRole('button', { name: 'Confirm?' }).click();
  await expect.poll(async () => (await pursuits(page)).length).toBe(2);
  await shot('edited-and-deleted');
  check('deleting asks to confirm, then removes it from disk', !(await pursuits(page)).some((p) => p.title.includes('backtrader')));
};

// T4 re-grade D1: Discard closes the drafts and records "discarded" on that intake call, not on any other.
const discardDrafts = async (page, seen, { shot, check }) => {
  await page.locator('[data-intake-text]').fill(TEXT);
  await page.getByRole('button', { name: 'Understand' }).click();
  await expect(page.locator('#intake-drafts tbody tr')).toHaveCount(3);
  await page.locator('#intake-drafts').getByRole('button', { name: 'Discard' }).click();
  await expect(page.locator('#intake-drafts')).toHaveCount(0);
  await shot('discarded');
  check('Discard closes the drafts and saves nothing', (await pursuits(page)).length === 2);
  const actions = async () => (await intakeTraces(page, seen)).map((t) => t.outcome?.user?.action).sort();
  await expect.poll(actions).toEqual(['discarded', 'saved']);
  check('the discarded intake call records "discarded"; the saved one is untouched', true, await actions());
};

test('J2 type goals → 3 pursuits', async ({ page, evidence }) => {
  const seen = new Set();
  await understand(page, seen, evidence);
  await editAndSave(page, evidence);
  await traced(page, seen, evidence);
  await survivesReload(page, evidence);
  await editAndDelete(page, evidence);
  await discardDrafts(page, seen, evidence);
});
