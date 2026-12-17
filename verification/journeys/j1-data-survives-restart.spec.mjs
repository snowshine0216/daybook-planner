// J1: add a task → restart the server on the same data dir → reload: the task is still there, on disk, with a snapshot.
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect } from './evidence.mjs';
import { startServer } from '../../server/main.mjs';

const TITLE = 'Survive a restart';
const dir = mkdtempSync(join(tmpdir(), 'daybook-j1-'));
const stop = (s) => new Promise((r) => s.close(r));
// Until the first write the file does not exist (a poll must keep trying, not stop on ENOENT).
const onDisk = () => (existsSync(join(dir, 'items.json')) ? JSON.parse(readFileSync(join(dir, 'items.json'), 'utf8')) : []);

const addTask = async (page, url, { shot, check }) => {
  await page.goto(`${url}/#day`);
  await expect(page.locator('#foot')).toContainText('Saved on this Mac');
  await page.locator('#qa-title').fill(`${TITLE} @10 #life`);
  await page.locator('#quick-add button[type=submit]').click();
  await page.locator('[data-item]', { hasText: TITLE }).waitFor();
  await expect.poll(() => onDisk().some((i) => i.title === TITLE)).toBe(true);
  await shot('added');
  check('footer says data is saved on this Mac', (await page.locator('#foot').innerText()).includes('Saved on this Mac'));
  check('items.json on disk has the task', onDisk().find((i) => i.title === TITLE)?.slot === 10, onDisk());
};

test('J1 data survives a server restart', async ({ page, evidence }) => {
  // This journey's own server has no replay; with briefs on, opening the app would make a live LLM call. J7/J8 test briefs.
  writeFileSync(join(dir, 'settings.json'), JSON.stringify([{ id: 'proactive', morning: false, evening: false, weekly: false }]));
  const first = await startServer({ port: 0, dataDir: dir });
  const port = first.address().port;
  await addTask(page, `http://127.0.0.1:${port}`, evidence);
  await stop(first);
  const second = await startServer({ port, dataDir: dir });
  await page.reload();
  const card = page.locator('[data-item]', { hasText: TITLE });
  await card.waitFor();
  await evidence.shot('after-restart');
  const saved = onDisk().find((i) => i.title === TITLE);
  const domId = await card.getAttribute('data-item');
  const slotAttr = await card.evaluate((el) => el.closest('.tl-item')?.getAttribute('data-start'));
  evidence.check('task is listed after the restart', (await card.count()) === 1);
  evidence.check('post-restart DOM id and slot match items.json on disk (C14)', Boolean(saved && domId === saved.id && Number(slotAttr) === saved.slot), { saved, domId, slotAttr });
  evidence.check('items.json still has the task after the restart', onDisk().filter((i) => i.title === TITLE).length === 1, onDisk());
  evidence.check('a daily snapshot folder exists', readdirSync(join(dir, 'snapshots')).length === 1, readdirSync(join(dir, 'snapshots')));
  await stop(second);
});
