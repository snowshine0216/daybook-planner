// J6 (T13): Overview KPIs, goals table, task filters, notes timeline and search, each cross-checked against the data files on disk.
// The expected numbers are counted here from items.json / notes.json / pursuits.json / weekTargets.json, never from the app's code.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';

const TODAY = '2026-12-16'; // Wednesday: this week is Mon 12-14 … Sun 12-20 (2026-W51)
const WEEK = ['2026-12-14', '2026-12-20'];
const G1 = { id: 'j6-thesis', kind: 'outcome', title: 'Thesis', why: '', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6, status: 'active' };
const G2 = { id: 'j6-spanish', kind: 'outcome', title: 'Spanish A2', why: '', startDate: '2026-12-01', targetDate: '2027-06-30', weeklyBudgetHours: 3, status: 'active' };
const MILESTONES = [{ id: 'j6-m1', goalId: G1.id, month: '2026-12', title: 'Chapter 1', effortHours: 20, status: 'open' },
  { id: 'j6-m2', goalId: G2.id, month: '2026-12', title: 'Basics', effortHours: 10, status: 'open' }];
const pursuit = (id, goalId, milestoneId, title, effortHours) => ({ id, goalId, milestoneId, kind: 'project', title, effortHours, status: 'active', resources: [] });
// j6-p4 has no goal, as Plan-flow pursuits do (T13 grade M1).
const PURSUITS = [pursuit('j6-p1', G1.id, 'j6-m1', 'Write chapter 1', 12), pursuit('j6-p2', G1.id, 'j6-m1', 'Read sources', 8), pursuit('j6-p3', G2.id, 'j6-m2', 'Grammar drills', 10),
  pursuit('j6-p4', null, null, 'Side project', 6)];
const TARGETS = [{ id: 'j6-t1', weekKey: '2026-W51', pursuitId: 'j6-p1', hours: 4 }, { id: 'j6-t2', weekKey: '2026-W51', pursuitId: 'j6-p3', hours: 2 },
  { id: 'j6-t3', weekKey: '2026-W52', pursuitId: 'j6-p1', hours: 5 }, { id: 'j6-t4', weekKey: '2026-W50', pursuitId: 'j6-p1', hours: 6 }]; // W50 puts Thesis behind
const task = (id, title, date, slot, hours, status, pursuitId = null, defers = 0) => ({ id, title, date, slot, hours, category: 'growth', notes: '', status,
  doneAt: null, defers: Array.from({ length: defers }, () => ({ reason: 'busy' })), pursuitId, createdAt: `2026-12-01T00:00:${id.slice(-2)}Z` });
const ITEMS = [task('j6-i01', 'Draft intro', '2026-12-14', 9, 2, 'done', 'j6-p1'), task('j6-i02', 'Draft methods', '2026-12-17', 9, 2, 'open', 'j6-p1', 2),
  task('j6-i03', 'Read Smith 2019', '2026-12-15', 20, 1, 'done', 'j6-p2'), task('j6-i04', 'Read Lee 2021', '2026-12-18', 20, 1, 'open', 'j6-p2'),
  task('j6-i05', 'Verb drill', '2026-12-15', 7, 1, 'done', 'j6-p3'), task('j6-i06', 'Verb drill 2', '2026-12-21', 7, 1, 'open', 'j6-p3'),
  task('j6-i07', 'Groceries', TODAY, 18, 1, 'open'), task('j6-i08', 'Old report', '2026-12-10', 10, 1, 'open', null, 1),
  task('j6-i09', 'Book dentist', null, null, 1, 'open'), task('j6-i10', 'Draft abstract', null, null, 1, 'open', 'j6-p1'),
  task('j6-i11', 'Pay rent', '2026-12-11', 9, 1, 'done'), task('j6-i12', 'Spanish podcast', '2026-12-09', 8, 1, 'open', 'j6-p3'),
  task('j6-i13', 'Outline section 2', TODAY, 14, 1, 'open', 'j6-p1'), task('j6-i14', 'Side project hour', '2026-12-15', 14, 2, 'done', 'j6-p4')];
const note = (id, date, kind, text, link) => ({ id, date, kind, text, link, mood: null, tags: [], createdAt: `${date}T0${id.slice(-1)}:00:00Z`, updatedAt: `${date}T0${id.slice(-1)}:00:00Z` });
const NOTES = [note('j6-n1', '2026-12-15', 'learning', 'Outlines before drafting save rewrites', { type: 'goal', id: G1.id }),
  note('j6-n2', TODAY, 'question', 'Which sources are primary?', { type: 'pursuit', id: 'j6-p2' }), note('j6-n3', TODAY, 'thought', 'Library is quieter in the morning', null),
  note('j6-n4', '2026-12-15', 'thought', 'Ser vs estar again', { type: 'item', id: 'j6-i05' }), note('j6-n5', '2026-12-12', 'learning', 'Short drafts beat long plans', null),
  note('j6-n6', '2026-12-14', 'question', 'Is A2 by June realistic?', { type: 'goal', id: G2.id }),
  note('j6-n7', TODAY, 'thought', 'Buy oat milk too', { type: 'item', id: 'j6-i07' }), note('j6-n8', '2026-12-15', 'learning', 'Small side wins keep energy up', { type: 'pursuit', id: 'j6-p4' })]; // M2: linked, but to no goal

const disk = (c) => JSON.parse(readFileSync(join(process.env.DAYBOOK_DATA_DIR, `${c}.json`), 'utf8'));
const api = (page, method, path, body) => page.evaluate(([m, p, b]) => fetch(p, { method: m, headers: { 'content-type': 'application/json', 'x-daybook-confirm': 'DELETE' }, body: b && JSON.stringify(b) }).then((r) => r.status), [method, path, body]);
const SEED = { goals: [G1, G2], milestones: MILESTONES, pursuits: PURSUITS, weekTargets: TARGETS, items: ITEMS, notes: NOTES };

const seed = async (page) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00+08:00`));
  await page.goto('/');
  for (const [c, rows] of Object.entries(SEED)) {
    await api(page, 'DELETE', `/api/data/${c}`);
    for (const r of rows) await api(page, 'PUT', `/api/data/${c}/${r.id}`, r);
  }
  await page.goto('/#overview');
  await page.reload();
  await expect(page.locator('#ov-task-count')).toBeVisible();
};

// ---- expected values, counted from the files ----
const sum = (list) => list.reduce((a, i) => a + i.hours, 0);
const inWeek = (i) => Boolean(i.date) && i.date >= WEEK[0] && i.date <= WEEK[1];
const goalOfItem = (i) => disk('pursuits').find((p) => p.id === i.pursuitId)?.goalId ?? null;
const expectedKpis = () => {
  const [items, notes, week] = [disk('items'), disk('notes'), disk('items').filter(inWeek)];
  const kinds = ['learning', 'thought', 'question'].map((k) => notes.filter((n) => (n.kind ?? 'thought') === k).length);
  return { week: `${week.filter((i) => i.status === 'done').length} / ${week.length}`, 'goal-hours': `${sum(week.filter((i) => goalOfItem(i) && i.status === 'done'))}h`,
    overdue: String(items.filter((i) => i.date && i.date < TODAY && i.status === 'open').length), inbox: String(items.filter((i) => !i.date && i.status === 'open').length),
    notes: String(notes.length), target: sum(disk('weekTargets').filter((t) => t.weekKey === '2026-W51')), kinds };
};
const WHEN = { '': () => true, week: inWeek, overdue: (i) => i.date && i.date < TODAY && i.status === 'open', inbox: (i) => !i.date, later: (i) => i.date > WEEK[1] };
const expectedTasks = ({ status = 'open', goal = '', when = '', query = '' }) => disk('items').filter((i) => (status === 'all' || i.status === status)
  && (!goal || (goal === 'none' ? !goalOfItem(i) : goalOfItem(i) === goal)) && WHEN[when](i) && i.title.toLowerCase().includes(query)).map((i) => i.id).sort();
const noteGoal = (n) => (!n.link ? null : n.link.type === 'goal' ? n.link.id : n.link.type === 'pursuit'
  ? disk('pursuits').find((p) => p.id === n.link.id)?.goalId : goalOfItem(disk('items').find((i) => i.id === n.link.id) ?? {}));
const expectedNotes = ({ goal = '', query = '' }) => disk('notes').filter((n) => (!goal || (goal === 'none' ? !noteGoal(n) : noteGoal(n) === goal))
  && n.text.toLowerCase().includes(query)).map((n) => n.id).sort();

// ---- what the page shows ----
const shownKpis = (page) => page.locator('[data-kpi]').evaluateAll((ks) => Object.fromEntries(ks.map((k) => [k.dataset.kpi, k.querySelector('b').textContent])));
const shownTasks = (page) => page.locator('.ov-tasks tbody tr').evaluateAll((rows) => rows.map((r) => r.dataset.itemId).sort());
const shownNotes = (page) => page.locator('.ov-notes li').evaluateAll((lis) => lis.map((l) => l.dataset.noteId).sort());
const setFilters = async (page, { status = 'open', goal = '', when = '', query = '' }) => {
  await page.locator('#ov-status').selectOption(status);
  await page.locator('#ov-goal').selectOption(goal);
  await page.locator('#ov-when').selectOption(when);
  await page.locator('#ov-q').fill(query);
};

const kpisMatch = async (page, { check }, label) => {
  const [shown, want] = [await shownKpis(page), expectedKpis()];
  const keys = ['week', 'goal-hours', 'overdue', 'inbox', 'notes'];
  check(`${label}: KPI tiles equal the counts from the data files`, keys.every((k) => shown[k] === want[k]), { shown, want });
  const subs = await page.locator('[data-kpi] small:last-child').allTextContents();
  check(`${label}: goal-hour target and note kinds equal the files`, subs.includes(`of ${want.target}h targeted this week`)
    && subs.some((s) => s.startsWith(`${want.kinds[0]} learning`) && s.includes(`${want.kinds[1]} thought`) && s.includes(`${want.kinds[2]} question`)), { subs, want });
};

const COMBOS = [{}, { status: 'done' }, { status: 'all', goal: G1.id }, { status: 'all', goal: 'none' }, { when: 'overdue' }, { status: 'all', when: 'inbox' },
  { status: 'all', when: 'later' }, { status: 'all', when: 'week', goal: G2.id }, { status: 'all', query: 'draft' }];
const taskFilters = async (page, { shot, check }) => {
  const total = disk('items').length;
  for (const f of COMBOS) {
    await setFilters(page, f);
    const want = expectedTasks(f);
    await expect.poll(() => shownTasks(page)).toEqual(want);
    check(`tasks ${JSON.stringify(f)}: rows and "n of ${total}" equal items.json`, await page.locator('#ov-task-count').textContent() === `${want.length} of ${total} tasks`, want);
  }
  await setFilters(page, { status: 'all', goal: 'none' });
  await shot('tasks-no-goal');
  await setFilters(page, {});
  const order = await page.locator('.ov-tasks tbody tr').evaluateAll((rows) => rows.map((r) => r.dataset.itemId));
  check('open tasks run by date and hour, inbox last', order.at(0) === 'j6-i12' && ['j6-i09', 'j6-i10'].includes(order.at(-1)), order);
};

const NOTE_COMBOS = [{}, { goal: G1.id }, { goal: G2.id }, { goal: 'none' }, { query: 'draft' }];
const notesTimeline = async (page, { shot, check }) => {
  for (const f of NOTE_COMBOS) {
    await setFilters(page, { status: 'all', ...f });
    const want = expectedNotes(f);
    await expect.poll(() => shownNotes(page)).toEqual(want);
    check(`notes ${JSON.stringify(f)}: timeline and count equal notes.json`, await page.locator('#ov-note-count').textContent() === `${want.length} of ${disk('notes').length} notes`, want);
  }
  await setFilters(page, { status: 'all', goal: G1.id });
  const learning = page.locator('.ov-notes li[data-note-id="j6-n1"]');
  check('the goal-linked learning shows with its kind and goal', /Learning/.test(await learning.textContent()) && /Goal · Thesis/.test(await learning.textContent()));
  await shot('thesis-filter');
  const days = await page.locator('.ov-day h3 button').evaluateAll((bs) => bs.map((x) => x.dataset.date));
  check('timeline days run newest first', days.length >= 2 && days.join() === days.toSorted().reverse().join(), days);
};

const doneHours = (pursuitIds) => sum(disk('items').filter((i) => pursuitIds.includes(i.pursuitId) && i.status === 'done'));
const goalDoneMatches = async (page, { check }, label) => {
  for (const g of [G1, G2]) {
    const done = doneHours(disk('pursuits').filter((p) => p.goalId === g.id).map((p) => p.id));
    const cell = await page.locator(`tr[data-goal-id="${g.id}"] td`).nth(1).textContent();
    check(`${label}: ${g.title} done hours in the goals table equal items.json (${done}h)`, cell.trim().startsWith(`${done} / `), cell);
  }
};
const goalsTable = async (page, evidence) => {
  const { check } = evidence;
  await setFilters(page, {});
  await goalDoneMatches(page, evidence, 'on load');
  const loose = await page.locator('tr[data-pursuit-id="j6-p4"] td').nth(1).textContent();
  check('the pursuit with no goal is listed with done hours from items.json', /Pursuits with no goal/.test(await page.locator('.ov-loose').textContent()) && loose.startsWith(`${doneHours(['j6-p4'])} / 6h`), loose);
  await page.locator(`[data-action="ov-goal"][data-goal="${G2.id}"]`).click();
  await expect(page.locator('#ov-goal')).toHaveValue(G2.id);
  check('clicking a goal filters tasks and notes to it', (await shownTasks(page)).join() === expectedTasks({ goal: G2.id }).join() && (await shownNotes(page)).join() === expectedNotes({ goal: G2.id }).join());
};

const paceAgrees = async (page, { check }) => {
  const overview = await page.locator('.ov-goals [data-pace]').allTextContents();
  await page.locator('[data-view="goals"]').click();
  const goals = await page.locator('.goal-card [data-pace]').allTextContents();
  check('pace labels in Overview equal those on the Goals tab (Thesis behind, Spanish on track)', overview.length === 2 && overview.join('|') === goals.join('|')
    && /^behind \d+h$/.test(overview[0]) && overview[1] === 'on track', { overview, goals });
};

// A goal task done on the Day view (T13 grade N2): the goal-hours tile and the Thesis row must follow the file.
const doneElsewhere = async (page, evidence) => {
  const before = expectedKpis()['goal-hours'];
  await page.locator('[data-view="day"]').click();
  await page.locator('[data-item]', { hasText: 'Outline section 2' }).locator('[data-action="toggle"]').click();
  await expect.poll(() => disk('items').find((i) => i.id === 'j6-i13').status).toBe('done');
  await page.locator('[data-view="overview"]').click();
  await expect(page.locator('[data-kpi="goal-hours"] b')).toHaveText(expectedKpis()['goal-hours']);
  evidence.check(`goal hours moved ${before} → ${expectedKpis()['goal-hours']} after a goal task was done`, before !== expectedKpis()['goal-hours']);
  await kpisMatch(page, evidence, 'after marking Outline section 2 done on the Day view');
  await goalDoneMatches(page, evidence, 'after the Day change');
};

const narrow = async (page, { shot, check }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator('#ov-task-count')).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('390px wide: the Overview page does not scroll sideways', over <= 0, over);
  const narrowCtl = await page.locator('.ov-filters input, .ov-filters select').evaluateAll((els) => els.filter((e) => e.clientWidth < 120).map((e) => `${e.id} ${e.clientWidth}px`));
  check('390px wide: search and every filter select stay readable (at least 120px)', narrowCtl.length === 0, narrowCtl);
  const split = await page.locator('.ov-tasks td button.link, .ov-target').evaluateAll((els) => els.filter((e) => {
    const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1;
  }).map((e) => e.textContent));
  check('390px wide: a task date or goal target date never breaks across lines', split.length === 0, split);
  await shot('narrow', { fullPage: true });
};

test('J6 overview: KPIs, filters and search equal the data files', async ({ page, evidence }) => {
  await seed(page);
  await evidence.shot('overview');
  await kpisMatch(page, evidence, 'on load');
  await taskFilters(page, evidence);
  await notesTimeline(page, evidence);
  await goalsTable(page, evidence);
  await paceAgrees(page, evidence);
  await doneElsewhere(page, evidence);
  await narrow(page, evidence);
});
