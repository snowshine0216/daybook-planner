// J7 (T14): proactive briefs once per period. Before 06:00 nothing → 07:30 one morning brief → reload twice: still one record and
// one brief.morning call → Regenerate replaces it (still one) → 21:30 the evening summary → Sunday: the check-in proposes next week,
// Apply writes the blocks to items.json, Undo takes them back. D4: no note text in any brief trace. Replay `j7-brief` (crafted).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { foldTraces } from '../../js/lib/traces.js';

const DATA = process.env.DAYBOOK_DATA_DIR;
const WED = '2026-12-16';
const THU = '2026-12-17';
const SUN = '2026-12-20';
const LONG = 'Readthewholeappendixofthethesisbeforefriday'.repeat(2);
const SECRET = 'SECRET-J7 note text';
const onDisk = (name) => (existsSync(join(DATA, `${name}.json`)) ? JSON.parse(readFileSync(join(DATA, `${name}.json`), 'utf8')) : []);
const traceRecords = () => readdirSync(join(DATA, 'traces')).filter((f) => f.endsWith('.jsonl'))
  .flatMap((f) => readFileSync(join(DATA, 'traces', f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
// Brief calls of this journey only (other journeys share the data dir): their facts name the J7 goal.
const briefCalls = (job) => foldTraces(traceRecords()).filter((t) => t.job === job && JSON.stringify(t.request).includes('Ship the thesis'));
const api = (page, method, path, body) => page.evaluate(([m, p, b]) => fetch(p, { method: m, headers: { 'content-type': 'application/json', 'x-daybook-confirm': 'DELETE' }, body: b && JSON.stringify(b) }).then((r) => r.status), [method, path, body]);
const task = (id, title, date, slot, hours, extra = {}) => ({ id, title, date, slot, hours, category: 'growth', notes: '', status: 'open', doneAt: null, defers: [], createdAt: 'x', updatedAt: 'x', ...extra });
const SEED = {
  goals: [{ id: 'j7-goal', kind: 'outcome', title: 'Ship the thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6, status: 'active' }],
  milestones: [{ id: 'j7-m1', goalId: 'j7-goal', month: '2026-12', title: 'Chapter 1', effortHours: 20, status: 'open' }],
  pursuits: [{ id: 'j7-p1', goalId: 'j7-goal', milestoneId: 'j7-m1', kind: 'project', title: 'Write chapter 1', effortHours: 12, deadline: '2027-01-31', status: 'active', resources: [], prerequisites: [], minSession: 1, maxSession: 2 }],
  weekTargets: [{ id: 'j7-w51', weekKey: '2026-W51', pursuitId: 'j7-p1', hours: 3 }, { id: 'j7-w52', weekKey: '2026-W52', pursuitId: 'j7-p1', hours: 4 }],
  items: [task('j7-pages', 'Morning pages', WED, 8, 1, { status: 'done' }), task('j7-draft', 'Draft intro', WED, 19, 2, { pursuitId: 'j7-p1' }),
    task('j7-groceries', 'Groceries', WED, 18, 1), task('j7-old', 'Old report', '2026-12-10', 10, 1), task('j7-long', LONG, THU, 20, 1)],
  notes: [{ id: 'j7-note', text: SECRET, date: WED, kind: 'thought', link: null, tags: [], createdAt: 'x', updatedAt: 'x' }],
  briefs: [], availability: [], settings: [], // settings cleared: briefs on, as by default
};

const at = async (page, iso) => { await page.clock.setFixedTime(new Date(iso)); await page.reload(); await expect(page.locator('#period-label')).not.toHaveText(/^\s*$/); };
const seed = async (page) => {
  await page.clock.setFixedTime(new Date(`${WED}T05:30:00+08:00`));
  await page.goto('/');
  for (const [c, rows] of Object.entries(SEED)) {
    await api(page, 'DELETE', `/api/data/${c}`);
    for (const r of rows) await api(page, 'PUT', `/api/data/${c}/${r.id}`, r);
  }
};
const morningOnDisk = () => onDisk('briefs').filter((b) => b.kind === 'morning' && b.period === WED);

const beforeSix = async (page, { shot, check }) => {
  await at(page, `${WED}T05:30:00+08:00`);
  await expect(page.locator('.day-grid')).toBeVisible();
  await page.waitForTimeout(300);
  check('05:30: no brief card and no brief on disk', await page.locator('.brief').count() === 0 && onDisk('briefs').length === 0, onDisk('briefs'));
  await shot('before-six');
};

const morning = async (page, { shot, check }) => {
  await at(page, `${WED}T07:30:00+08:00`);
  const card = page.locator('.brief[data-brief="morning"]');
  await expect(card).toHaveAttribute('data-status', 'ready');
  check('07:30: the morning brief shows its checked text', /Start with "Groceries" at 18:00/.test(await card.locator('.brief-text').textContent()));
  check('the pace chip comes from the data: behind 1h', await card.locator('[data-pace]').textContent() === 'behind 1h');
  await shot('morning');
  for (const n of [1, 2]) await at(page, `${WED}T07:4${n}:00+08:00`);
  await expect(card).toHaveAttribute('data-status', 'ready');
  check('after two reloads: exactly one morning record for today on disk, status ready, checks passed', morningOnDisk().length === 1 && morningOnDisk()[0].status === 'ready' && morningOnDisk()[0].checks.ok, morningOnDisk());
  check('after two reloads: exactly one brief.morning call in the traces', briefCalls('brief.morning').length === 1, briefCalls('brief.morning').length);
};

const regenerate = async (page, { check }) => {
  await page.locator('[data-action="brief-regen"][data-kind="morning"]').click();
  await expect.poll(() => briefCalls('brief.morning').length).toBe(2);
  await expect(page.locator('.brief[data-brief="morning"]')).toHaveAttribute('data-status', 'ready');
  check('Regenerate makes a new call but keeps one record for the day', morningOnDisk().length === 1 && morningOnDisk()[0].callId === briefCalls('brief.morning').map((t) => t.id).at(-1));
};

const evening = async (page, { shot, check }) => {
  await at(page, `${WED}T21:30:00+08:00`);
  const card = page.locator('.brief[data-brief="evening"]');
  await expect(card).toHaveAttribute('data-status', 'ready');
  check('21:30: the evening summary counts what got done today from the data', /Done today: 1 task, 1h \(Morning pages\)/.test(await card.textContent()) && /Notes today: 1/.test(await card.textContent()));
  check('the morning brief is still the one record of the morning', morningOnDisk().length === 1 && briefCalls('brief.morning').length === 2);
  await shot('evening');
};

// M4/N3/N4 (T14 grade): two tabs open Thursday 07:30 at the same time at 390px. One claim, one generation (one plan
// traceId; a repair shares it); a tab that saw the pending record catches up when it becomes visible; no sideways scroll.
const thursdayPlans = () => new Set(foldTraces(traceRecords()).filter((t) => t.job === 'brief.morning' && JSON.stringify(t.request).includes(THU)).map((t) => t.traceId));
const openTab = async (page, bad, iso = `${THU}T07:30:00+08:00`) => {
  const t = await page.context().newPage();
  t.on('response', (r) => { if (r.status() >= 400 && !(r.status() === 409 && /\/api\/data\/briefs\//.test(r.url()))) bad.push(`${r.status()} ${r.url()}`); });
  t.on('pageerror', (e) => bad.push(String(e)));
  await t.setViewportSize({ width: 390, height: 844 });
  await t.clock.setFixedTime(new Date(iso));
  return t;
};
const titleFits = tab => tab.locator('.tl-item [data-item="j7-long"] .title').evaluate(title => {
  const slot = title.closest('.tl-item').getBoundingClientRect();
  const box = title.getBoundingClientRect();
  return box.height > 0 && box.top >= slot.top && box.bottom <= slot.bottom && title.textContent.length > 80;
});

const twoTabs = async (page, { check, dir }) => {
  const bad = [];
  const tabs = [await openTab(page, bad), await openTab(page, bad)];
  await Promise.all(tabs.map((t) => t.goto('/')));
  await expect.poll(() => onDisk('briefs').find((b) => b.id === `morning:${THU}`)?.status).toBe('ready');
  for (const t of tabs) await t.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  for (const t of tabs) await expect(t.locator('.brief[data-brief="morning"]')).toHaveAttribute('data-status', 'ready');
  check('two tabs at once: one Thursday morning record and one generation (one plan id) in the traces', onDisk('briefs').filter((b) => b.id === `morning:${THU}`).length === 1 && thursdayPlans().size === 1, [...thursdayPlans()]);
  const widths = await Promise.all(tabs.map((t) => t.evaluate(() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll('.brief')].map((b) => b.scrollWidth - b.clientWidth)])));
  check('390px: an unbroken task title wraps inside the card (no sideways scroll)', widths.every(([w, ...over]) => w <= 390 && over.every((o) => o <= 0)), widths);
  check('390px: the long 20:00 task title stays inside its hour in both tabs', (await Promise.all(tabs.map(titleFits))).every(Boolean));
  await tabs[0].screenshot({ path: join(dir, 'two-tabs-390.png'), fullPage: true });
  check('the two tabs had no errors (a 409 on the lost claim is the expected answer)', bad.length === 0, bad);
  await Promise.all(tabs.map((t) => t.close()));
};

const nextWeekHours = () => onDisk('items').filter((i) => i.pursuitId === 'j7-p1' && i.date >= '2026-12-21' && i.date <= '2026-12-27').reduce((a, i) => a + i.hours, 0);
// D2 (T14 re-grade): a second window still showing Apply cannot apply the same check-in again.
const applyTwice = async (page, card, check) => {
  const bad = [];
  const other = await openTab(page, bad, `${SUN}T09:00:00+08:00`);
  await other.goto('/');
  await expect(other.locator('.brief[data-brief="weekly"] [data-action="brief-apply"]')).toBeVisible();
  await card.locator('[data-action="brief-apply"]').click();
  await expect.poll(nextWeekHours).toBe(4);
  check('Apply writes next week\'s 4h target as blocks of the pursuit in items.json', nextWeekHours() === 4);
  await other.locator('.brief[data-brief="weekly"] [data-action="brief-apply"]').click();
  await expect(other.locator('.brief[data-brief="weekly"] .proposal')).toHaveAttribute('data-status', 'applied');
  check('D2: Apply in a second window that still showed Apply adds nothing; it now shows Applied', nextWeekHours() === 4 && bad.length === 0, { hours: nextWeekHours(), bad });
  await other.close();
};
const sunday = async (page, { shot, check }) => {
  await at(page, `${SUN}T09:00:00+08:00`);
  const card = page.locator('.brief[data-brief="weekly"]');
  await expect(card).toHaveAttribute('data-status', 'ready');
  check('Sunday: the check-in shows this week against its target and next week', /0 \/ 3h this week · 4h next week/.test(await card.textContent()));
  check('nothing is written before Apply', nextWeekHours() === 0);
  await shot('sunday-checkin');
  await applyTwice(page, card, check);
  await card.locator('[data-action="brief-undo"]').click();
  await expect.poll(nextWeekHours).toBe(0);
  await expect.poll(() => briefCalls('brief.weekly').at(-1)?.outcome?.user?.action).toBe('undone');
  const w = briefCalls('brief.weekly').at(-1);
  check('Undo takes them back; the check-in trace records applied then undone', nextWeekHours() === 0 && w?.outcome?.user?.action === 'undone', w?.outcome);
  check('one check-in record for the week', onDisk('briefs').filter((b) => b.kind === 'weekly').length === 1);
};

// D1 (T14 re-grade): Monday still shows last week's open check-in, without Regenerate (it would take this week's period).
// D7/D10 (third grade): Apply whose block saves fail leaves the check-in "applying"; the card stays (Monday) and offers Apply
// again, which finishes with the same blocks; Undo stays on the card after Apply.
const interrupted = async (page, card, check) => {
  await page.route('**/api/data/items/**', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()));
  await card.locator('[data-action="brief-apply"]').click();
  await expect(card.locator('.proposal')).toHaveAttribute('data-status', 'applying');
  await expect(card.locator('.pstate')).toHaveText('Apply was interrupted');
  check('D7: saves failed: the card stays "Apply was interrupted" with Apply and Undo; the record keeps its blocks and undo',
    await card.locator('[data-action="brief-apply"]').count() === 1 && await card.locator('[data-action="brief-undo"]').count() === 1
    && onDisk('briefs').find((b) => b.id === 'weekly:2026-W51').proposal.undo.length === 2, onDisk('briefs').find((b) => b.id === 'weekly:2026-W51').proposal.status);
  await page.unroute('**/api/data/items/**');
  await at(page, '2026-12-21T09:05:00+08:00');
  await card.locator('[data-action="brief-apply"]').click();
  await expect(card.locator('.proposal')).toHaveAttribute('data-status', 'applied');
  await expect.poll(nextWeekHours).toBe(4);
  check('D7: Apply again finishes it: 4h, the planned blocks once, and the card (D10) still offers Undo on Monday', nextWeekHours() === 4
    && await card.locator('[data-action="brief-undo"]').count() === 1);
  await card.locator('[data-action="brief-undo"]').click();
  await expect.poll(nextWeekHours).toBe(0);
};
const monday = async (page, { shot, check }) => {
  const w = onDisk('briefs').find((b) => b.id === 'weekly:2026-W51');
  const { writes, undo, ...proposal } = w.proposal;
  await api(page, 'PUT', `/api/data/briefs/${encodeURIComponent(w.id)}`, { ...w, proposal: { ...proposal, status: 'proposed' }, rev: 'reset-by-J7' });
  await at(page, '2026-12-21T09:00:00+08:00');
  const card = page.locator('.brief[data-brief="weekly"]');
  await expect(card.locator('[data-action="brief-apply"]')).toBeVisible();
  check('D1: Monday shows last week\'s check-in with Apply and no Regenerate', await card.locator('[data-action="brief-regen"]').count() === 0);
  check('D1: no check-in for this week is written on Monday', !onDisk('briefs').some((b) => b.id === 'weekly:2026-W52'));
  await shot('monday-last-checkin');
  await interrupted(page, card, check);
};

test('J7 briefs: one per period after reloads, evening summary, Sunday check-in as a proposal', async ({ page, evidence }) => {
  await seed(page);
  await beforeSix(page, evidence);
  await morning(page, evidence);
  await regenerate(page, evidence);
  await evening(page, evidence);
  await twoTabs(page, evidence);
  await sunday(page, evidence);
  await monday(page, evidence);
  const leaked = traceRecords().filter((r) => String(r.job ?? '').startsWith('brief.') && JSON.stringify(r).includes(SECRET));
  evidence.check('D4: no note text in any brief trace', leaked.length === 0, leaked.length);
});
