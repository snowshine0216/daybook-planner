// Cross-process exclusive directory lock for Daybook's file store (C11, D4).
import { mkdir, writeFile, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** @param {number} pid @returns {boolean} */
const pidAlive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (/** @type {any} */ e) { return e.code !== 'ESRCH'; }
};

/** @param {string} lockDir @param {number} staleMs @returns {Promise<boolean>} */
const isStale = async (lockDir, staleMs) => {
  try {
    const raw = await readFile(join(lockDir, 'owner.json'), 'utf8');
    const info = JSON.parse(raw);
    if (Number.isInteger(info?.pid) && !pidAlive(info.pid)) return true;
    return Number.isFinite(info?.at) && Date.now() - info.at > staleMs;
  } catch {
    const info = await stat(lockDir).catch(() => null);
    return Boolean(info && Date.now() - info.mtimeMs > staleMs);
  }
};

/** @param {string} lockDir @param {number} timeoutMs @param {number} staleMs @param {number} retryMs */
const acquire = async (lockDir, timeoutMs, staleMs, retryMs) => {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    try {
      await mkdir(lockDir);
      await writeFile(join(lockDir, 'owner.json'), JSON.stringify({ pid: process.pid, at: Date.now() }));
      return;
    } catch (/** @type {any} */ e) {
      if (e.code !== 'EEXIST') throw e;
      if (await isStale(lockDir, staleMs)) { await rm(lockDir, { recursive: true, force: true }); continue; }
      if (Date.now() >= deadline) throw Object.assign(new Error('store lock timeout'), { code: 'LOCK_TIMEOUT' });
      await sleep(retryMs);
    }
  }
};

/** @template T @param {string} dir @param {() => Promise<T>} task @param {{ timeoutMs?: number, staleMs?: number, retryMs?: number }} [opts] @returns {Promise<T>} */
export const withFsLock = async (dir, task, { timeoutMs = 5000, staleMs = 15000, retryMs = 8 } = {}) => {
  await mkdir(dir, { recursive: true });
  const lockDir = join(dir, '.data.lock');
  await acquire(lockDir, timeoutMs, staleMs, retryMs);
  try { return await task(); } finally { await rm(lockDir, { recursive: true, force: true }); }
};
