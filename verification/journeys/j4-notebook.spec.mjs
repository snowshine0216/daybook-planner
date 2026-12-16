// J4 (T11): capture a learning linked to a goal, a question linked to its pursuit and a plain thought → Notebook filters
// → link the thought by editing it → Goals card lists all three → reload. Asserts on notes.json on disk.
// Overview arrives in T13, which extends this journey with the Overview check.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';

const TODAY = '2026-12-16';
const GOAL = { id: 'j4-goal', kind: 'outcome', title: 'Thesis', why: 'finish the degree', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6, status: 'active' };
const PURSUIT = { id: 'j4-p1', goalId: 'j4-goal', milestoneId: null, kind: 'project', title: 'Write chapter 1', effortHours: 12, status: 'active', resources: [] };
const LEARNING = 'Outlines before drafting save rewrites #method';
const QUESTION = 'How many hours does a chapter really take?';
const THOUGHT = 'Library is quieter in the morning';

const notesOnDisk = () => JSON.parse(readFileSync(join(process.env.DAYBOOK_DATA_DIR, 'notes.json'), 'utf8'));
const byText = (text) => notesOnDisk().find((n) => n.text === text);
const api = (page, method, path, body) => page.evaluate(([m, p, b]) => fetch(p, { method: m, headers: { 'content-type': 'application/json', 'x-daybook-confirm': 'DELETE' }, body: b && JSON.stringify(b) }).then((r) => r.status), [method, path, body]);

const seed = async (page) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00+08:00`));
  await page.goto('/');
  for (const c of ['notes', 'goals', 'pursuits', 'items', 'milestones', 'weekTargets']) await api(page, 'DELETE', `/api/data/${c}`);
  await api(page, 'PUT', `/api/data/goals/${GOAL.id}`, GOAL);
  await api(page, 'PUT', `/api/data/pursuits/${PURSUIT.id}`, PURSUIT);
  await page.reload();
};

const capture = async (page, text, kind, link) => {
  await page.locator('#cap-text').fill(text);
  await page.locator('#cap-kind').selectOption(kind);
  if (link) await page.locator('#cap-link').selectOption({ label: link });
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect.poll(() => Boolean(byText(text))).toBe(true);
};

const captureThree = async (page, { shot, check }) => {
  await expect(page.locator('#cap-link option', { hasText: 'Thesis' })).toHaveCount(1);
  await capture(page, LEARNING, 'learning', 'Thesis');
  await capture(page, QUESTION, 'question', 'Write chapter 1');
  await capture(page, THOUGHT, 'thought', null);
  await shot('day-after-capture');
  const [l, q, t] = [byText(LEARNING), byText(QUESTION), byText(THOUGHT)];
  check('the learning is stored with kind and its goal link', l.kind === 'learning' && l.link?.type === 'goal' && l.link.id === GOAL.id && l.tags.includes('method'), l);
  check('the question is linked to the pursuit', q.kind === 'question' && q.link?.type === 'pursuit' && q.link.id === PURSUIT.id, q);
  check('the plain thought has no link', t.kind === 'thought' && t.link === null, t);
  check('the form is back to Thought / No link after saving', await page.locator('#cap-kind').inputValue() === 'thought' && await page.locator('#cap-link').inputValue() === '');
};

const count = (page) => page.locator('.jr-count').textContent();

const notebookFilters = async (page, { shot, check }) => {
  await page.locator('[data-view="notebook"]').click();
  await expect(page.locator('.jr-count')).toHaveText('3 of 3 notes');
  check('the learning shows its kind and goal', await page.locator('.note', { hasText: 'Outlines before drafting' }).locator('.note-link').textContent() === 'Goal · Thesis');
  await page.locator('[data-action="note-kind"][data-kind="learning"]').click();
  check('Learnings filter: 1 of 3', await count(page) === '1 of 3 notes');
  await page.locator('[data-action="note-kind"][data-kind=""]').click();
  await page.locator('#notebook-link').selectOption({ label: 'Thesis' });
  await expect(page.locator('.jr-count')).toHaveText('2 of 3 notes');
  await shot('notebook-thesis-filter');
  check('Thesis filter also holds the pursuit question', await page.locator('.note', { hasText: QUESTION }).count() === 1);
  await page.locator('#notebook-link').selectOption({ label: 'Not linked' });
  await expect(page.locator('.jr-count')).toHaveText('1 of 3 notes');
};

const linkByEditing = async (page, { shot, check }) => {
  await page.locator('.note', { hasText: THOUGHT }).getByRole('button', { name: 'Edit' }).click();
  const form = page.locator('form[data-form="note-edit"]');
  await form.locator('select[name="kind"]').selectOption('learning');
  await form.locator('select[name="link"]').selectOption({ label: 'Thesis' });
  await form.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => byText(THOUGHT)?.link?.id).toBe(GOAL.id);
  check('the edit stored kind learning + goal link', byText(THOUGHT).kind === 'learning', byText(THOUGHT));
  await expect(page.locator('.jr-count')).toHaveText('0 of 3 notes');
  await page.locator('#notebook-link').selectOption({ label: 'Thesis' });
  await expect(page.locator('.jr-count')).toHaveText('3 of 3 notes');
  await shot('notebook-after-edit');
};

const goalsCard = async (page, { shot, check }) => {
  await page.locator('[data-view="goals"]').click();
  const card = page.locator(`.goal-card[data-goal-id="${GOAL.id}"]`);
  await expect(card.locator('.gc-notes summary')).toHaveText('Notes (3)');
  const texts = await card.locator('.gc-notes li').allTextContents();
  check('the goal card lists the learning, the question and the newly linked note', [LEARNING, QUESTION, THOUGHT].every((t) => texts.some((x) => x.includes(t))), texts);
  await shot('goal-card-notes');
  await page.reload();
  await expect(page.locator(`.goal-card[data-goal-id="${GOAL.id}"] .gc-notes summary`)).toHaveText('Notes (3)');
  check('still on the goal card after a reload', true);
  await page.goto('/#journal');
  await page.reload();
  await expect(page.locator('.jr-count')).toHaveText('3 of 3 notes');
  check('an old #journal link opens the Notebook', await page.locator('[data-view="notebook"]').getAttribute('aria-selected') === 'true');
};

test('J4 notebook: learning linked to a goal shows in Notebook and Goals', async ({ page, evidence }) => {
  await seed(page);
  await captureThree(page, evidence);
  await notebookFilters(page, evidence);
  await linkByEditing(page, evidence);
  await goalsCard(page, evidence);
});
