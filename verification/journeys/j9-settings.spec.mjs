// Destructive controls run against their own disposable planner with synthetic notes and a replay-only gateway.
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { startServer } from '../../server/main.mjs';

const secret = 'J9 private notebook entry';
const read = (dir, name) => JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8'));
const logs = (dir) => readdirSync(join(dir, 'traces')).filter((f) => f.endsWith('.jsonl'))
  .map((f) => readFileSync(join(dir, 'traces', f), 'utf8')).join('');
const setting = (page, key) => page.locator('[data-setting="' + key + '"]');
const visit = (page, name) => page.locator('[data-view="' + name + '"]').click();
const saved = (page) => expect(setting(page, 'coach')).toBeEnabled();

const defaults = async (page, dir, { check, shot }) => {
  await saved(page);
  await expect(page.locator('.settings-keys li')).toHaveCount(3);
  check('key status, prices and trace storage visible', await page.locator('.settings-prices').isVisible() && await page.locator('.settings-storage').isVisible());
  check('replay keys do not masquerade as real credentials', await page.getByText('Key missing').count() === 3);
  await shot('defaults', { fullPage: true });
  for (const key of ['morning', 'evening', 'weekly']) {
    await setting(page, key).uncheck();
    await saved(page);
  }
  for (const key of ['intake', 'plan', 'roadmap', 'coach', 'brief']) {
    await setting(page, key).selectOption('qwen-nothink');
    await saved(page);
  }
  const prefs = read(dir, 'settings');
  const models = prefs.find((d) => d.id === 'models');
  check('all five defaults persisted', ['intake', 'plan', 'roadmap', 'coach', 'brief'].every((k) => models[k] === 'qwen-nothink'));
  check('all three switches persisted', ['morning', 'evening', 'weekly'].every((k) => prefs.find((d) => d.id === 'proactive')[k] === false));
};

const ask = async (page, dir, count) => {
  await visit(page, 'coach');
  if (count === 1) await page.reload();
  await expect(page.locator('#coach-model')).toHaveValue('qwen-nothink');
  await page.locator('#coach-text').fill('How am I doing on Thesis?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.turn-coach')).toHaveCount(count);
  await expect.poll(() => read(dir, 'chats')[0].turns.length).toBe(count * 2);
  await visit(page, 'settings');
  await saved(page);
  return logs(dir).trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.type === 'trace').at(-1);
};

const sharing = async (page, dir, { check, shot }) => {
  const first = await ask(page, dir, 1);
  check('off by default, no note in any trace', read(dir, 'notes')[0].text === secret && first.job === 'coach.chat' && !logs(dir).includes(secret));
  check('saved coach model used after reload', first.model === 'qwen-nothink');
  await setting(page, 'notesOptIn').check();
  await saved(page);
  await page.reload();
  await expect(setting(page, 'notesOptIn')).toBeChecked();
  const shared = await ask(page, dir, 2);
  check('explicit opt-in includes the note', JSON.stringify(shared.request).includes(secret));
  await page.setViewportSize({ width: 390, height: 844 });
  await setting(page, 'notesOptIn').uncheck();
  await saved(page);
  const last = await ask(page, dir, 3);
  check('opt-out excludes note on next request', !JSON.stringify(last.request).includes(secret));
  await expect(page.locator('.settings-storage')).toBeVisible();
  check('mobile page fits', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot('mobile', { fullPage: true });
};

const confirm = async (page, kind, wrong, right) => {
  const form = page.locator('[data-wipe="' + kind + '"]');
  await form.locator('input').fill(wrong);
  await form.locator('button').click();
  await expect(form.locator('input:invalid')).toHaveCount(1);
  await form.locator('input').fill(right);
  const done = page.waitForResponse((r) => r.url().endsWith('/api/settings/' + kind) && r.ok());
  await form.locator('button').click();
  await done;
};

const wipe = async (page, dir, { check, shot }) => {
  await confirm(page, 'data', 'delete', 'DELETE');
  await expect(page.locator('.toast-msg')).toContainText('Planner cleared');
  const trash = join(dir, 'trash');
  const snapshot = join(trash, readdirSync(trash)[0]);
  check('one recovery copy contains the private note and all chats', readdirSync(trash).length === 1 && read(snapshot, 'notes')[0].text === secret && read(snapshot, 'chats')[0].turns.length === 6);
  check('planner reset retains traces', ['settings', 'notes', 'chats'].every((k) => !read(dir, k).length) && logs(dir).includes(secret));
  await confirm(page, 'traces', 'DELETE', 'DELETE TRACES');
  await expect(page.locator('.settings-storage strong')).toHaveText('0 B');
  check('trace deletion leaves recovery data', !logs(dir) && read(snapshot, 'notes')[0].text === secret);
  await shot('cleared');
};

test('J9 Settings preferences, note consent and separate typed deletions', async ({ page, evidence }) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'daybook-j9-'));
  writeFileSync(join(dataDir, 'notes.json'), JSON.stringify([{ id: 'n', date: '2026-12-16', text: secret, tags: [] }]));
  const env = { DAYBOOK_LLM_REPLAY: join(import.meta.dirname, 'replay') };
  const server = await startServer({ port: 0, dataDir, llm: { env } });
  try {
    await page.clock.setFixedTime(new Date('2026-12-16T05:30:00+08:00'));
    await page.goto('http://127.0.0.1:' + server.address().port + '/#settings');
    await defaults(page, dataDir, evidence);
    await sharing(page, dataDir, evidence);
    await wipe(page, dataDir, evidence);
  } finally { server.close(); }
});
