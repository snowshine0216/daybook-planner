// Local cross-process mutex: SQLite owns the OS lock until close or process death.
// The stable lock file is never removed: no expiry, heartbeat, PID reuse or reclaim race.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** @param {DatabaseSync} db @param {number} timeoutMs @param {number} retryMs */
const acquire = async (db, timeoutMs, retryMs) => {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    try { db.exec('BEGIN IMMEDIATE'); return; }
    catch (/** @type {any} */ e) {
      if (e.errcode !== 5) throw e; // SQLITE_BUSY only; corruption/I/O errors must surface.
      if (Date.now() >= deadline) throw Object.assign(new Error('store lock timeout'), { code: 'LOCK_TIMEOUT' });
      await sleep(retryMs);
    }
  }
};

/** @template T @param {string} dir @param {() => Promise<T>} task @param {{ timeoutMs?: number, staleMs?: number, retryMs?: number }} [opts] @returns {Promise<T>} */
export const withFsLock = async (dir, task, { timeoutMs = 5000, retryMs = 8 } = {}) => {
  await mkdir(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, '.data-lock.sqlite'), { timeout: 0 });
  try {
    await acquire(db, timeoutMs, retryMs);
    return await task();
  } finally { db.close(); }
};
