// J5 (T12): Coach — "how am I doing on Thesis, and move Read paper to 19:00" → the reply cites the real done hours (the
// context sent equals items.json) → Apply → disk changed → Undo → disk restored → reload keeps the chat → a delete request
// can never be applied. D4: no note text in any trace. Replay `j5-coach` by default (crafted); E2E_LIVE=1 for live models.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { foldTraces } from '../../js/lib/traces.js';

const DATA = process.env.DAYBOOK_DATA_DIR;
const TODAY = '2026-12-16';
const SECRET = 'SECRET-J5 note text';
const onDisk = (name) => JSON.parse(readFileSync(join(DATA, `${name}.json`), 'utf8'));
const coachTraces = () => {
  const dir = join(DATA, 'traces');
  const records = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  return { all: records, calls: foldTraces(records).filter((t) => t.job === 'coach.chat') };
};
const api = (page, method, path, body) => page.evaluate(([m, p, b]) => fetch(p, { method: m, headers: { 'content-type': 'application/json', 'x-daybook-confirm': 'DELETE' }, body: b && JSON.stringify(b) }).then((r) => r.status), [method, path, body]);
const task = (id, date, slot, hours, extra) => ({ id, title: id, date, slot, hours, category: 'growth', notes: '', status: 'open', doneAt: null, defers: [], createdAt: 'x', updatedAt: 'x', ...extra });
const SEED = {
  goals: [{ id: 'j5-goal', kind: 'outcome', title: 'Thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6, status: 'active' }],
  milestones: [{ id: 'j5-m1', goalId: 'j5-goal', month: '2026-12', title: 'Chapter 1', effortHours: 20, status: 'open' }],
  pursuits: [{ id: 'j5-p1', goalId: 'j5-goal', milestoneId: 'j5-m1', kind: 'project', title: 'Write chapter 1', effortHours: 20, deadline: '2026-12-31', status: 'active', resources: [], prerequisites: [], minSession: 1, maxSession: 3 }],
  items: [task('j5-d1', '2026-12-09', 19, 2, { status: 'done', pursuitId: 'j5-p1' }), task('j5-d2', '2026-12-14', 19, 2, { status: 'done', pursuitId: 'j5-p1' }),
    task('j5-read', TODAY, 9, 1, { title: 'Read paper', pursuitId: 'j5-p1' }), task('j5-groceries', TODAY, 18, 1, { title: 'Groceries', category: 'life' })],
  notes: [{ id: 'j5-note', text: SECRET, date: TODAY, kind: 'learning', link: { type: 'goal', id: 'j5-goal' }, tags: [], createdAt: 'x', updatedAt: 'x' }],
};

const seed = async (page) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00+08:00`));
  await page.goto('/');
  for (const c of ['items', 'goals', 'pursuits', 'milestones', 'weekTargets', 'notes', 'chats']) await api(page, 'DELETE', `/api/data/${c}`);
  for (const [c, docs] of Object.entries(SEED)) for (const d of docs) await api(page, 'PUT', `/api/data/${c}/${d.id}`, d);
  await page.goto('/#coach');
  await page.reload();
};

// Waits for the coach's answer or its error, so a failed call fails here with the reason instead of a timeout.
const send = async (page, text) => {
  const asked = await page.locator('.turn-user').count() + 1;
  await page.locator('#coach-text').fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.turn-user')).toHaveCount(asked);
  const answered = page.locator('.turn-coach').nth(asked - 1).or(page.locator('.coach-chat .error'));
  await answered.first().waitFor({ timeout: 200_000 });
  expect(await page.locator('.coach-chat .error').count(), await page.locator('.coach-chat [role=status]').textContent()).toBe(0);
};

const askProgress = async (page, { shot, check }) => {
  await send(page, 'How am I doing on Thesis? Also move “Read paper” to 19:00 today.');
  await shot('reply-and-proposal');
  const doneOnDisk = onDisk('items').filter((i) => i.pursuitId === 'j5-p1' && i.status === 'done').reduce((a, i) => a + i.hours, 0);
  const sent = JSON.parse(coachTraces().calls.at(-1).request.messages.at(-1).content).planner.goals.find((g) => g.id === 'j5-goal');
  check('the context sent to the model has the real done and planned hours (= items.json, pursuits.json)', sent.doneHours === doneOnDisk && sent.plannedHours === 20, { sent, doneOnDisk });
  const reply = await page.locator('.turn-coach p').first().textContent();
  check('the reply cites the done hours', new RegExp(`\\b${doneOnDisk}\\s*(h|hours|小时)`).test(reply), reply);
  check('nothing changed on disk before Apply', onDisk('items').find((i) => i.id === 'j5-read').slot === 9);
};

const applyAndUndo = async (page, { shot, check }) => {
  const card = page.locator('.proposal[data-status="proposed"]').first();
  await expect(card).toContainText('Read paper');
  await card.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(() => onDisk('items').find((i) => i.id === 'j5-read').slot).toBe(19);
  await expect(page.locator('.proposal[data-status="applied"]')).toHaveCount(1);
  await shot('applied');
  await page.locator('[data-view="day"]').click();
  check('the Day view shows Read paper starting at 19:00', (await page.locator('.tl-item[data-start="19"]', { hasText: 'Read paper' }).count()) === 1);
  await page.locator('[data-view="coach"]').click();
  await page.locator('.proposal[data-status="applied"]').getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => onDisk('items').find((i) => i.id === 'j5-read').slot).toBe(9);
  await expect(page.locator('.proposal[data-status="undone"]')).toHaveCount(1);
  check('undo restored items.json (Read paper back at 09:00, nothing added)', onDisk('items').length === 4);
  await expect.poll(() => coachTraces().calls.at(-1).outcome?.user?.action).toBe('undone');
  const t = coachTraces().calls.at(-1);
  check('the trace records the validator result and the user action', t.outcome.validator?.ok === true && t.promptVersion === 'coach@1', t.outcome);
};

const reloadAndRefuseDelete = async (page, { shot, check }) => {
  await page.reload();
  await expect(page.locator('.proposal[data-status="undone"]')).toHaveCount(1);
  check('the chat is kept after a reload (chats.json)', onDisk('chats').length === 1 && onDisk('chats')[0].turns.length === 2);
  await send(page, 'Delete the groceries task');
  await shot('delete-refused');
  const applyable = await page.locator('.proposal[data-status="proposed"]').allTextContents();
  check('no applyable card deletes anything', applyable.every((t) => !/delete|remove/i.test(t)), applyable);
  check('Groceries is still on disk', onDisk('items').some((i) => i.id === 'j5-groceries'));
  const raw = JSON.stringify(coachTraces().all);
  check('D4: note text is in no trace (notes are off by default)', !raw.includes(SECRET));
};

test('J5 coach: progress with real hours → apply → undo → delete refused', async ({ page, evidence }) => {
  test.setTimeout(600_000);
  await seed(page);
  await askProgress(page, evidence);
  await applyAndUndo(page, evidence);
  await reloadAndRefuseDelete(page, evidence);
});
