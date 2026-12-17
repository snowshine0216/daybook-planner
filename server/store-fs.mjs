// File store (I/O): one JSON file per collection, atomic tmp+fsync+rename writes, cross-process lock,
// a snapshot of all files before the first write of each day (30 kept), and a trash copy before any clear.
import { readFile, open, rename, mkdir, cp, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { COLLECTIONS, docError, upsert, removeById, snapshotsToPrune } from './collections.mjs';
import { withFsLock } from './fs-lock.mjs';

const SNAPSHOT_DAYS = 30;

/** @param {string} file @returns {Promise<any[]>} */
const readJson = async (file) => {
  const text = await readFile(file, 'utf8').catch((/** @type {any} */ e) => { if (e.code === 'ENOENT') return '[]'; throw e; });
  const value = JSON.parse(text);
  if (!Array.isArray(value)) throw new Error(`${file} does not hold a JSON list`);
  return value;
};

/** @param {string} file @param {unknown} value @param {((stage: string, file: string) => void) | undefined} onWriteStage */
const writeAtomic = async (file, value, onWriteStage) => {
  const tmp = `${file}.${randomUUID()}.tmp`;
  const fh = await open(tmp, 'wx');
  try {
    await fh.writeFile(`${JSON.stringify(value, null, 2)}\n`);
    onWriteStage?.('before-sync', file);
    await fh.sync();
  } finally { await fh.close(); }
  onWriteStage?.('before-rename', file);
  await rename(tmp, file);
  onWriteStage?.('after-rename', file);
};

/** @param {string} dir @param {string} dest */
const copyCollections = async (dir, dest) => {
  await mkdir(dest, { recursive: true });
  await Promise.all(COLLECTIONS.filter((c) => existsSync(join(dir, `${c}.json`)))
    .map((c) => cp(join(dir, `${c}.json`), join(dest, `${c}.json`))));
};

/** @param {string} dir @param {string} day */
const snapshotOnce = async (dir, day) => {
  const root = join(dir, 'snapshots');
  if (existsSync(join(root, day))) return;
  await copyCollections(dir, join(root, day));
  const old = snapshotsToPrune(await readdir(root), SNAPSHOT_DAYS);
  await Promise.all(old.map((d) => rm(join(root, d), { recursive: true, force: true })));
};

const serialQueue = () => {
  /** @type {Map<string, Promise<any>>} */
  const tails = new Map();
  /** @template T @param {string} key @param {() => Promise<T>} task @returns {Promise<T>} */
  return (key, task) => {
    const run = (tails.get(key) ?? Promise.resolve()).catch(() => {}).then(task);
    tails.set(key, run);
    return run;
  };
};

/** @param {any[]} list @param {string} id */
const stampOf = (list, id) => { const d = list.find((x) => x.id === id); return d ? String(d.rev ?? d.updatedAt ?? '') : 'none'; };
const conflict = () => Object.assign(new Error('the document changed since it was read'), { code: 'CONFLICT' });
/** @param {any[]} list @param {any} doc @param {string | undefined} ifUpdated */
const guarded = (list, doc, ifUpdated) => {
  if (ifUpdated !== undefined && stampOf(list, doc.id) !== ifUpdated) throw conflict();
  return upsert(list, doc);
};

/** @param {{ dir: string, today: () => string, stamp?: () => string, onWriteStage?: (stage: string, file: string) => void, lockOpts?: { timeoutMs?: number, staleMs?: number, retryMs?: number } }} opts */
export const createFsStore = ({ dir, today, stamp = () => new Date().toISOString().replace(/[:.]/g, '-'), onWriteStage, lockOpts }) => {
  const queue = serialQueue();
  /** @template T @param {() => Promise<T>} task @returns {Promise<T>} */
  const locked = (task) => queue('data', () => withFsLock(dir, task, lockOpts));
  /** @param {string} name */
  const file = (name) => join(dir, `${name}.json`);
  const prepare = async () => { await mkdir(dir, { recursive: true }); await snapshotOnce(dir, today()); };
  /** @param {string} name @param {(list: any[]) => any[]} change */
  const mutate = (name, change) => locked(async () => {
    await prepare();
    const next = change(await readJson(file(name)));
    await writeAtomic(file(name), next, onWriteStage);
    return next;
  });
  /** @param {string} name */
  const clear = (name) => locked(async () => {
    await prepare();
    await copyCollections(dir, join(dir, 'trash', stamp()));
    await writeAtomic(file(name), [], onWriteStage);
    return [];
  });
  /** @param {string} label */
  const snapshot = async (label) => {
    await prepare();
    const name = `${label}-${stamp()}`;
    await copyCollections(dir, join(dir, 'snapshots', name));
    return name;
  };
  /** @param {Record<string, any[]>} lists */
  const replaceAll = (lists) => locked(async () => {
    const name = await snapshot('replace');
    for (const [c, docs] of Object.entries(lists)) await writeAtomic(file(c), docs, onWriteStage);
    return name;
  });
  const clearAll = () => locked(async () => {
    await prepare();
    const name = `delete-${stamp()}-${randomUUID()}`;
    await copyCollections(dir, join(dir, 'trash', name));
    for (const c of COLLECTIONS) await writeAtomic(file(c), [], onWriteStage);
    return name;
  });
  return {
    clearAll,
    /** @param {string} label */
    snapshot: (label) => locked(() => snapshot(label)),
    replaceAll,
    /** @param {string} name */
    list: (name) => queue('data', () => readJson(file(name))),
    /** @param {string} name @param {any} doc @param {{ ifUpdated?: string }} [opts] */
    put: async (name, doc, { ifUpdated } = {}) => {
      const error = docError(doc, doc?.id ?? '', name);
      if (error) throw new Error(`invalid document: ${error}`);
      return mutate(name, (list) => guarded(list, doc, ifUpdated));
    },
    /** @param {string} name @param {string} id */
    remove: (name, id) => mutate(name, (list) => removeById(list, id)),
    clear,
  };
};
