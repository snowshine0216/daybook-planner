// Hold an initial collection read while the native file chooser is open. Its result must still reach the app after paint.
import { expect } from './evidence.mjs';

export const chooseAcrossRepaint = async (page, file) => {
  const gate = Promise.withResolvers();
  const pending = Promise.withResolvers();
  await page.route('**/api/data/pursuits', async (route) => {
    pending.resolve();
    await gate.promise;
    await route.continue();
  });
  await page.reload();
  await pending.promise;
  const chooserReady = page.waitForEvent('filechooser');
  await page.locator('#plan-import-file').click();
  const chooser = await chooserReady;
  const roadmap = await page.locator('[data-roadmap-text]').elementHandle();
  gate.resolve();
  await expect.poll(() => roadmap.evaluate((el) => el.isConnected)).toBe(false);
  await chooser.setFiles(file);
  await page.unroute('**/api/data/pursuits');
};
