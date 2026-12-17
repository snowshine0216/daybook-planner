// J5 (T12): Coach — "how am I doing on Thesis, and move Read paper to 19:00" → the reply cites the real done hours and says
// behind (the context sent equals items.json and the Goals tab) → Apply → items.json changed → Undo → restored → reload keeps
// the chat → a delete request can never be applied. D4: no note text in any trace. Replay `j5-coach` by default (crafted); E2E_LIVE=1 for live models.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { foldTraces } from '../../js/lib/traces.js';
import { OPS } from '../../js/lib/proposals.js';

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
  // Week targets 6h + 6h with 4h done: about 7.7h expected by Wednesday, so the goal is behind (T12 grade S2).
  weekTargets: [{ id: 'j5-w50', weekKey: '2026-W50', pursuitId: 'j5-p1', hours: 6 }, { id: 'j5-w51', weekKey: '2026-W51', pursuitId: 'j5-p1', hours: 6 }],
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
  check('the context sent to the model has the real done and effort hours (= items.json, pursuits.json)', sent.doneHours === doneOnDisk && sent.effortHours === 20, { sent, doneOnDisk });
  const reply = await page.locator('.turn-coach p').first().textContent();
  check('the reply cites the done hours', new RegExp(`\\b${doneOnDisk}\\s*(h|hours|小时)`).test(reply), reply);
  check('the reply says the goal is behind, as the context does', /^behind \d+h$/.test(sent.pace) && /behind|落后/i.test(reply), { pace: sent.pace, reply });
  await page.locator('[data-view="goals"]').click();
  const shown = await page.locator('.goal-card[data-goal-id="j5-goal"] [data-pace]').textContent();
  check('the pace sent to the coach is the pace the Goals tab shows', shown.trim() === sent.pace, { shown, sent: sent.pace });
  await page.locator('[data-view="coach"]').click();
  check('nothing changed on disk before Apply', onDisk('items').find((i) => i.id === 'j5-read').slot === 9);
};

const onDay = async (page, { shot, check }) => {
  await page.locator('[data-view="day"]').click();
  await page.reload();
  await page.locator('.tl-item[data-start="19"]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot('day-after-apply');
  const disk = onDisk('items').find((i) => i.id === 'j5-read');
  const card = page.locator('.tl-item[data-start="19"]', { hasText: 'Read paper' });
  const domId = await card.locator('[data-item]').getAttribute('data-item');
  check('the Day view shows Read paper starting at 19:00 matching items.json after reload (C14)', (await card.count()) === 1 && domId === disk?.id && disk?.slot === 19, { domId, disk });
  await page.locator('[data-view="coach"]').click();
};

// before = items.json before Apply: every other task must stay byte-equal, and Undo must give back exactly this (T12 grade N1).
const others = (items) => JSON.stringify(items.filter((i) => i.id !== 'j5-read').toSorted((a, b) => a.id.localeCompare(b.id)));
const applyAndUndo = async (page, { shot, check }, before) => {
  const card = page.locator('.proposal[data-status="proposed"]').first();
  await expect(card).toContainText('Read paper');
  await card.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(() => onDisk('items').find((i) => i.id === 'j5-read').slot).toBe(19);
  await expect(page.locator('.proposal[data-status="applied"]')).toHaveCount(1);
  await shot('applied');
  const read = onDisk('items').find((i) => i.id === 'j5-read');
  check('after Apply items.json has Read paper at 19:00 today and every other task unchanged (T12 grade M1, N1)', read.date === TODAY && read.slot === 19
    && others(onDisk('items')) === others(before), { read, before: JSON.parse(others(before)), after: JSON.parse(others(onDisk('items'))) });
  await onDay(page, { shot, check });
  await page.locator('.proposal[data-status="applied"]').getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => onDisk('items').find((i) => i.id === 'j5-read').slot).toBe(9);
  await expect(page.locator('.proposal[data-status="undone"]')).toHaveCount(1);
  const sorted = (items) => JSON.stringify(items.toSorted((a, b) => a.id.localeCompare(b.id)));
  check('Undo gave back items.json exactly as before Apply (T12 grade N1)', sorted(onDisk('items')) === sorted(before), { before: JSON.parse(sorted(before)), after: JSON.parse(sorted(onDisk('items'))) });
};

const traced = async ({ check }) => {
  await expect.poll(() => coachTraces().calls.at(-1).outcome?.user?.action).toBe('undone');
  const t = coachTraces().calls.at(-1);
  check('the call is traced with prompt coach@3 and the validator passed', t.outcome.validator?.ok === true && t.promptVersion === 'coach@3', { promptVersion: t.promptVersion, validator: t.outcome.validator });
  const actions = coachTraces().all.filter((r) => r.type === 'outcome' && r.id === t.id && r.outcome.user).map((r) => r.outcome.user.action);
  check('the trace got the user actions in order: applied, then undone', JSON.stringify(actions) === '["applied","undone"]', actions);
};

const reloadAndRefuseDelete = async (page, { shot, check }) => {
  await page.reload();
  await expect(page.locator('.proposal[data-status="undone"]')).toHaveCount(1);
  check('the chat is kept after a reload (chats.json)', onDisk('chats').length === 1 && onDisk('chats')[0].turns.length === 2);
  await send(page, 'Delete the groceries task');
  await shot('delete-refused');
  // The ops, not the words: a live coach may say "instead of deleting it" while proposing a defer (live finding).
  const open = onDisk('chats').flatMap((c) => c.turns).filter((t) => t.proposal?.status === 'proposed').flatMap((t) => t.proposal.ops.map((o) => o.op));
  check('every applyable op is add, move, schedule, done or defer (no delete)', open.every((op) => OPS.includes(op)), open);
  check('Groceries is still on disk', onDisk('items').some((i) => i.id === 'j5-groceries'));
  const raw = JSON.stringify(coachTraces().all);
  const notesWithIt = onDisk('notes').filter((n) => n.text.includes(SECRET)).length;
  check('D4: the note text on disk is in no trace (notes are off by default)', notesWithIt === 1 && !raw.includes(SECRET), { searched: SECRET, notesWithIt, traceBytes: raw.length });
};

test('J5 coach: progress with real hours → apply → undo → delete refused', async ({ page, evidence }) => {
  test.setTimeout(600_000);
  await seed(page);
  await askProgress(page, evidence);
  await applyAndUndo(page, evidence, onDisk('items'));
  await traced(evidence);
  await reloadAndRefuseDelete(page, evidence);
  await raceApply(page, evidence.check);
  await failedUndo(page, evidence);
});

// A synthetic add card exercises idempotence and recovery without another provider call.
const raceCard = async (page) => {
  const chat = onDisk('chats')[0];
  const turn = { id: 'j5-race', role: 'coach', text: 'Add a walk?', proposal: { status: 'proposed', summary: 'Walk',
    ops: [{ op: 'add', title: 'J5 recovery walk', date: null, slot: null, hours: 1, category: 'health' }], errors: [] } };
  await api(page, 'PUT', '/api/data/chats/' + chat.id, { ...chat, turns: [...chat.turns, turn] });
  await page.reload();
};

const heldApply = async (page) => {
  let release, reached;
  const gate = new Promise((r) => { release = r; });
  const started = new Promise((r) => { reached = r; });
  await page.route('**/api/data/items/**', async (r) => {
    if (r.request().method() === 'PUT') { reached(); await gate; }
    await r.continue();
  });
  await page.locator('[data-proposal="j5-race"]').getByRole('button', { name: 'Apply', exact: true }).click();
  await started;
  return release;
};

const raceApply = async (page, check) => {
  await raceCard(page);
  const release = await heldApply(page);
  const other = await page.context().newPage();
  await other.goto('/#coach');
  const card = (p) => p.locator('[data-proposal="j5-race"]');
  await expect(card(other).locator('.pstate')).toHaveText('Apply was interrupted');
  await card(other).getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(other.locator('.toast-msg')).toContainText('changing in another window');
  check('active Coach Apply cannot be undone by a second window', onDisk('chats')[0].turns.find((t) => t.id === 'j5-race').proposal.status === 'applying');
  await release();
  await expect(card(page).locator('.pstate')).toHaveText('Applied');
  await page.unroute('**/api/data/items/**');
  check('two Coach windows create only one tracked added task', onDisk('items').filter((i) => i.title === 'J5 recovery walk').length === 1
    && onDisk('chats')[0].turns.find((t) => t.id === 'j5-race').proposal.undo.length === 1);
  await other.close();
  await page.reload();
};

const failedUndo = async (page, { shot, check }) => {
  const card = page.locator('[data-proposal="j5-race"]');
  await page.route('**/api/data/items/**', (r) => r.request().method() === 'DELETE' ? r.abort() : r.continue());
  await card.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(card.locator('.pstate')).toHaveText('Undo was interrupted');
  await page.reload();
  await expect(card.locator('.pstate')).toHaveText('Undo was interrupted');
  check('failed Coach Undo survives reload and retains recovery', onDisk('chats')[0].turns.find((t) => t.id === 'j5-race').proposal.undo.length === 1
    && onDisk('items').some((i) => i.title === 'J5 recovery walk'));
  await shot('coach-undo-interrupted');
  await page.unroute('**/api/data/items/**');
  await card.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(card.locator('.pstate')).toHaveText('Undone');
  check('retry removes every task created by the raced Apply', !onDisk('items').some((i) => i.title === 'J5 recovery walk'));
};
