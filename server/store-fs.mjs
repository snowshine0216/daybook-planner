// File store (I/O): one JSON file per collection, atomic tmp+rename writes, one write queue shared by collections,
// a snapshot of all files before the first write of each day (30 kept), and a trash copy before any clear.
import { readFile, writeFile, rename, mkdir, cp, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { COLLECTIONS, upsert, removeById, snapshotsToPrune } from './collections.mjs';

const SNAPSHOT_DAYS = 30;

/** @param {string} file @returns {Promise<any[]>} */
const readJson = async (file) => {
  const text = await readFile(file, 'utf8').catch((/** @type {any} */ e) => { if (e.code === 'ENOENT') return '[]'; throw e; });
  const value = JSON.parse(text);
  if (!Array.isArray(value)) throw new Error(`${file} does not hold a JSON list`);
  return value;
};

/** @param {string} file @param {unknown} value */
const writeAtomic = async (file, value) => {
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`);
  await rename(tmp, file);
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

/** @param {{ dir: string, today: () => string, stamp?: () => string }} opts */
export const createFsStore = ({ dir, today, stamp = () => new Date().toISOString().replace(/[:.]/g, '-') }) => {
  const queue = serialQueue();
  /** @template T @param {string} _name @param {() => Promise<T>} task @returns {Promise<T>} */
  const enqueue = (_name, task) => queue('data', task);
  /** @param {string} name */
  const file = (name) => join(dir, `${name}.json`);
  const prepare = async () => { await mkdir(dir, { recursive: true }); await snapshotOnce(dir, today()); };
  /** @param {string} name @param {(list: any[]) => any[]} change */
  const mutate = (name, change) => enqueue(name, async () => {
    await prepare();
    const next = change(await readJson(file(name)));
    await writeAtomic(file(name), next);
    return next;
  });
  /** @param {string} name */
  const clear = (name) => enqueue(name, async () => {
    await prepare();
    await copyCollections(dir, join(dir, 'trash', stamp()));
    await writeAtomic(file(name), []);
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
  const replaceAll = (lists) => enqueue('data', async () => {
    const name = await snapshot('replace');
    await Promise.all(Object.entries(lists).map(([c, docs]) => writeAtomic(file(c), docs)));
    return name;
  });
  const clearAll = () => enqueue('data', async () => {
    await prepare();
    const name = `delete-${stamp()}-${randomUUID()}`;
    await copyCollections(dir, join(dir, 'trash', name));
    await Promise.all(COLLECTIONS.map((c) => writeAtomic(file(c), [])));
    return name;
  });
  return {
    clearAll,
    /** @param {string} label */
    snapshot: (label) => enqueue('data', () => snapshot(label)),
    replaceAll,
    /** @param {string} name */
    list: (name) => enqueue(name, () => readJson(file(name))),
    /** @param {string} name @param {any} doc @param {{ ifUpdated?: string }} [opts] */
    put: (name, doc, { ifUpdated } = {}) => mutate(name, (list) => guarded(list, doc, ifUpdated)),
    /** @param {string} name @param {string} id */
    remove: (name, id) => mutate(name, (list) => removeById(list, id)),
    clear,
  };
};
