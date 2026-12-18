// J20 (REFLECT): 九宫格 custom 对标 + default layout -> 阶段回顾 -> Recall -> two-tab conflict merge ->
// full private-marker audit on disk vs plan JSON/Markdown & Coach replay (off/on) -> real 390px mobile grid edit & reload.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { startServer } from '../../server/main.mjs';

const MARKER = 'PRIVATE-J20-SECRET-7d4b';
const REPLAY = join(import.meta.dirname, 'replay');
const read = (dir, name) => { const p = join(dir, `${name}.json`); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : []; };
const tracesText = (dir) => {
  try { return readdirSync(join(dir, 'traces')).filter((f) => f.endsWith('.jsonl')).map((f) => readFileSync(join(dir, 'traces', f), 'utf8')).join(''); }
  catch { return ''; }
};
const composeChinese = async (locator, text) => {
  await locator.focus();
  await locator.evaluate((el, t) => {
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
    el.value = t;
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: t }));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, text);
};

const seedFixture = (dir) => {
  writeFileSync(join(dir, 'settings.json'), JSON.stringify([
    { id: 'proactive', morning: false, evening: false, weekly: false },
    { id: 'privacy', notesOptIn: false },
    { id: 'models', coach: 'qwen-nothink' },
  ]));
  writeFileSync(join(dir, 'goals.json'), JSON.stringify([{ id: 'g1', kind: 'outcome', title: 'Thesis', startDate: '2026-12-01', targetDate: '2026-12-31', weeklyBudgetHours: 5 }]));
  writeFileSync(join(dir, 'pursuits.json'), JSON.stringify([{ id: 'p1', goalId: 'g1', title: 'Thesis draft', kind: 'project', effortHours: 10, deadline: '2026-12-31', status: 'active' }]));
  writeFileSync(join(dir, 'items.json'), JSON.stringify([{
    id: 'i1', pursuitId: 'p1', title: 'Read paper', date: '2026-12-18', slot: 9, hours: 1, status: 'done', doneAt: '2026-12-18T10:00:00Z',
    category: 'growth', completion: { accomplished: `${MARKER}-comp`, unfinished: `${MARKER}-unf`, updatedAt: '2026-12-18T10:01:00Z' },
  }]));
  writeFileSync(join(dir, 'notes.json'), JSON.stringify([{ id: 'n1', date: '2026-12-18', kind: 'thought', text: 'PUBLIC-OPTIN-NOTE-J20' }]));
};

const saveWeekRetro = async (page, dir, { shot }) => {
  await page.locator('[data-action=review-kind][data-kind=week]').click();
  await page.locator('[data-action=reflect-mode][data-mode=retro]').click();
  await page.locator('[data-form=reflect-retro] [name=goalVsActual]').fill(`周回顾目标达成 ${MARKER}-retro`);
  await page.locator('[data-form=reflect-retro] [name=nextMethod]').fill('下周先列核心假设');
  await shot('reflect-retro', { fullPage: true });
  await page.locator('[data-form=reflect-retro] button[type=submit]').click();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.kind === 'week')?.retro?.nextMethod).toBe('下周先列核心假设');
};

const exerciseGridAndRetro = async (page, dir, ev) => {
  await page.locator('[data-action=review-kind][data-kind=day]').click();
  await page.locator('[data-action=reflect-mode][data-mode=grid]').click();
  await page.locator('.jg-std summary').click();
  await page.locator('[data-action=grid-starter][data-title=积极主动]').click();
  await page.locator('[data-form=reflect-grid] [name=cellTitle]').fill(`积极主动-${MARKER}-std-title`);
  await page.locator('[data-form=reflect-grid] [name=cellPrompt]').fill(`可控部分-${MARKER}-std-prompt`);
  await page.locator('[data-form=reflect-grid] [name=text]').fill(`九宫格独一无二记录 ${MARKER}-grid`);
  await ev.shot('reflect-grid', { fullPage: true });
  await page.locator('[data-form=reflect-grid] button[type=submit]').click();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.id === 'day-2026-12-18')?.grid?.cells?.[0]?.title).toContain('积极主动');
  await page.locator('[data-action=grid-save-default]').click();
  await expect.poll(() => read(dir, 'settings').find((s) => s.id === 'reflect-grid-template')?.cells?.[0]?.title).toContain(`${MARKER}-std-title`);
  await saveWeekRetro(page, dir, ev);
  ev.check('grid custom standard default and week retro persisted on disk', true);
};

const exerciseRecall = async (page, { check }) => {
  await page.locator('#recall-q').fill('九宫格独一无二记录');
  const hit = page.locator('.rv-recall .hit');
  await expect(hit).toHaveCount(1);
  await hit.click();
  await expect(page.locator('[data-form=reflect-grid]')).toBeVisible();
  await page.locator('#recall-q').fill('黄金思维圈');
  await expect(page.locator('.rv-recall .hit')).toHaveCount(0);
  check('Recall opens matching grid section and excludes canned tips', true);
};

const exerciseConflict = async (page, context, base, dir, { check, shot }) => {
  const staleTab = await context.newPage();
  await staleTab.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
  await staleTab.goto(`${base}/#review`);
  await staleTab.locator('[data-action=review-kind][data-kind=day]').click();
  await staleTab.locator('[data-action=reflect-mode][data-mode=deep]').click();
  await page.locator('[data-action=reflect-mode][data-mode=quick]').click();
  await page.locator('.rv-reflect [name=wins]').fill('Tab1 Quick Win');
  await page.getByRole('button', { name: 'Save reflection' }).click();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.id === 'day-2026-12-18')?.wins).toBe('Tab1 Quick Win');
  await staleTab.locator('[data-form=reflect-deep] [name=event]').fill(`Tab2 深度冲突测试 ${MARKER}-deep`);
  await staleTab.locator('[data-form=reflect-deep] button[type=submit]').click();
  await expect(staleTab.locator('.rf-alert')).toBeVisible();
  await staleTab.locator('[data-action=reflect-retry]').click();
  await expect(staleTab.locator('.rf-alert')).toBeHidden();
  await staleTab.close();
  const doc = read(dir, 'reviews').find((r) => r.id === 'day-2026-12-18');
  check('two-tab conflict preserved draft and merged both Quick and Deep', doc.wins === 'Tab1 Quick Win' && doc.deep.event.includes(`${MARKER}-deep`));
  await shot('reflect-after-merge');
};

const askCoachBothStates = async (page) => {
  for (const optIn of [false, true]) {
    await page.locator('[data-view=settings]').click();
    const box = page.locator('[data-setting=notesOptIn]');
    await expect(box).toBeEnabled();
    if (optIn) await box.check(); else await box.uncheck();
    await page.locator('[data-view=coach]').click();
    await page.locator('#coach-text').fill('How am I doing on Thesis?');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('.turn-coach')).toHaveCount(optIn ? 2 : 1);
  }
};

const exercisePrivacy = async (page, dir, { check }) => {
  await page.locator('[data-view=goals]').click();
  const [jsonDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export plan (JSON)' }).click()]);
  const [mdDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Progress report (.md)' }).click()]);
  const [jsonText, mdText] = [readFileSync(await jsonDl.path(), 'utf8'), readFileSync(await mdDl.path(), 'utf8')];
  await askCoachBothStates(page);
  const traceDump = tracesText(dir);
  const diskDump = ['items', 'reviews', 'settings'].map((n) => readFileSync(join(dir, `${n}.json`), 'utf8')).join('\n');
  const allMarkers = ['-comp', '-unf', '-grid', '-std-title', '-std-prompt', '-retro', '-deep'].map((s) => `${MARKER}${s}`);
  const allOnDisk = allMarkers.every((m) => diskDump.includes(m));
  check('all 7 distinct private markers exist on disk and stay absent from exports and both Coach trace states',
    allOnDisk && jsonText.includes('Read paper') && mdText.includes('Thesis') && traceDump.includes('PUBLIC-OPTIN-NOTE-J20')
    && !jsonText.includes(MARKER) && !mdText.includes(MARKER) && !traceDump.includes(MARKER));
};

const exerciseMobileGrid = async (page, dir, { check, shot }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-view=review]').click();
  await page.locator('[data-action=review-kind][data-kind=day]').click();
  await page.locator('[data-action=reflect-mode][data-mode=grid]').click();
  await page.locator('[data-action=grid-select][data-cell=c2]').focus();
  await page.keyboard.press('Enter');
  await composeChinese(page.locator('[data-form=reflect-grid] [name=text]'), '手机端今日三件要事');
  await page.locator('[data-form=reflect-grid] button[type=submit]').click();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.id === 'day-2026-12-18')?.grid?.cells?.[1]?.text).toBe('手机端今日三件要事');
  await page.reload();
  await page.locator('[data-action=review-kind][data-kind=day]').click();
  await page.locator('[data-action=reflect-mode][data-mode=grid]').click();
  await expect(page.locator('[data-action=grid-select][data-cell=c2]')).toContainText('手机端今日三件要事');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('390px mobile 九宫格 keyboard edit survives reload with zero overflow', overflow <= 1, { overflow });
  await shot('reflect-grid-mobile', { fullPage: true });
};

test('J20 Reflect grid, period retro, Recall, two-tab conflict and privacy invariants', async ({ page, context, evidence }) => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-j20-'));
  seedFixture(dir);
  const srv = await startServer({ port: 0, dataDir: dir, llm: { env: { DAYBOOK_LLM_REPLAY: REPLAY } } });
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
    await page.goto(`${base}/#review`);
    await exerciseGridAndRetro(page, dir, evidence);
    await exerciseRecall(page, evidence);
    await exerciseConflict(page, context, base, dir, evidence);
    await exercisePrivacy(page, dir, evidence);
    await exerciseMobileGrid(page, dir, evidence);
  } finally {
    await srv.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
