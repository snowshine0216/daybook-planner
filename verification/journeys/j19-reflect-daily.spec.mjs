// J19 (REFLECT): manual completion summary + skip -> daily Reflect with task context, 深入想一想 & local tips ->
// opt-in next-day experiment -> next-day Day cue (briefs off) -> record outcome -> mobile 390px layout.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { startServer } from '../../server/main.mjs';

const read = (dir, name) => { const p = join(dir, `${name}.json`); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : []; };

const addTask = async (page, text) => {
  await page.locator('#qa-title').fill(text);
  await page.locator('#quick-add button[type=submit]').click();
};

const completeTasks = async (page, dir, { check, shot }) => {
  await addTask(page, '准备评审 @10 #work');
  await addTask(page, '发邮件 @11 #work');
  await page.locator('[data-item]', { hasText: '准备评审' }).locator('[data-action=toggle]').click();
  await expect(page.locator('#completion-form')).toBeVisible();
  await page.locator('#comp-acc').fill('写完两个方案的对比分析');
  await page.locator('#comp-unf').fill('还没确认客户最看重的指标');
  await shot('completion-sheet');
  await page.locator('#completion-form button[type=submit]').click();
  await expect(page.locator('#completion-sheet')).toBeHidden();
  await page.locator('[data-item]', { hasText: '发邮件' }).locator('[data-action=toggle]').click();
  await page.locator('#completion-form [data-action=comp-skip]').first().click();
  await expect(page.locator('#completion-sheet')).toBeHidden();
  const [a, b] = ['准备评审', '发邮件'].map((t) => read(dir, 'items').find((i) => i.title === t));
  check('completion summary persisted only on saved task, skipped task stays done without summary',
    a?.status === 'done' && a?.completion?.accomplished === '写完两个方案的对比分析' && b?.status === 'done' && !b?.completion);
};

const writeDailyReflect = async (page, dir, { check, shot }) => {
  await page.locator('.sched-head [data-action=open-reflect]').click();
  await expect(page.locator('[data-form=reflect-deep]')).toBeVisible();
  const taskOpt = await page.locator('[data-reflect-task] option', { hasText: '准备评审' }).getAttribute('value');
  await page.locator('[data-reflect-task]').selectOption(taskOpt);
  await expect(page.locator('.rf-ctx')).toContainText('写完两个方案的对比分析');
  await page.locator('[data-form=reflect-deep] [name=event]').fill('评审讨论中对方很快打断了细节展示');
  await page.locator('[data-form=reflect-deep] [name=assumption]').fill('我以为方案越详细越能说服对方');
  await page.locator('[data-form=reflect-deep] [name=nextAction]').fill('下次有人让我二选一，我先问最想解决什么问题');
  await page.locator('[data-action=reflect-tip-toggle]').click();
  await expect(page.locator('.rf-tip-box')).toBeVisible();
  await page.locator('[data-action=reflect-tip-next]').click();
  await page.locator('[data-action=reflect-tip-close]').click();
  await page.locator('[data-form=reflect-deep] [name=remindTomorrow]').check();
  await shot('reflect-daily', { fullPage: true });
  await page.locator('[data-form=reflect-deep] button[type=submit]').click();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.id === 'day-2026-12-18')?.experiment?.dueDate).toBe('2026-12-19');
  const saved = read(dir, 'reviews').find((r) => r.id === 'day-2026-12-18');
  check('daily reflection and next-day experiment saved without canned tip text', saved.deep.event.includes('评审讨论') && !JSON.stringify(saved).includes('黄金思维圈'));
};

const verifyNextDayFollowup = async (page, dir, base, { check, shot }) => {
  await page.clock.setFixedTime(new Date('2026-12-19T09:00:00+08:00'));
  await page.goto(`${base}/#day`);
  await page.reload();
  await expect(page.locator('.practice-cue')).toContainText('下次有人让我二选一，我先问最想解决什么问题');
  await shot('next-day-cue');
  await page.locator('.practice-cue [data-action=open-reflect]').click();
  await expect(page.locator('[data-form=reflect-followup]')).toBeVisible();
  await page.locator('[data-form=reflect-followup] input[value=tried]').check();
  await page.locator('[data-form=reflect-followup] [name=note]').fill('先问了目标，三分钟排除了一个方案');
  await page.locator('[data-form=reflect-followup] button[type=submit]').click();
  await expect.poll(() => read(dir, 'reviews').find((r) => r.id === 'day-2026-12-19')?.followup?.outcome).toBe('tried');
  const fu = read(dir, 'reviews').find((r) => r.id === 'day-2026-12-19').followup;
  check('next-day cue appeared with briefs off and immutable followup persisted',
    fu.outcome === 'tried' && fu.actionText === '下次有人让我二选一，我先问最想解决什么问题');
};

const checkMobileReflect = async (page, { check, shot }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('390px mobile Reflect view has zero horizontal overflow', overflow <= 1, { overflow });
  await shot('reflect-mobile', { fullPage: true });
};

test('J19 Reflect daily flow from task completion through next-day experiment followup', async ({ page, evidence }) => {
  const dir = mkdtempSync(join(tmpdir(), 'daybook-j19-'));
  writeFileSync(join(dir, 'settings.json'), JSON.stringify([{ id: 'proactive', morning: false, evening: false, weekly: false }]));
  const srv = await startServer({ port: 0, dataDir: dir, llm: { env: {} } });
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
    await page.goto(`${base}/#day`);
    await completeTasks(page, dir, evidence);
    await writeDailyReflect(page, dir, evidence);
    await verifyNextDayFollowup(page, dir, base, evidence);
    await checkMobileReflect(page, evidence);
  } finally {
    await srv.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
