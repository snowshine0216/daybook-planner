// File store (I/O): one JSON file per collection, atomic tmp+rename writes, one write queue shared by collections,
// a snapshot of all files before the first write of each day (30 kept), and a trash copy before any clear.
import { readFile, writeFile, rename, mkdir, cp, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { COLLECTIONS, upsert, removeById, snapshotsToPrune } from './collections.mjs';

const SNAPSHOT_DAYS = 30;

// Missing file = empty list. Anything else unreadable (corrupt JSON, not a list) fails loudly so a save can't wipe it.
const readJson = async (file) => {
  const text = await readFile(file, 'utf8').catch((e) => { if (e.code === 'ENOENT') return '[]'; throw e; });
  const value = JSON.parse(text);
  if (!Array.isArray(value)) throw new Error(`${file} does not hold a JSON list`);
  return value;
};

const writeAtomic = async (file, value) => {
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`);
  await rename(tmp, file);
};

const copyCollections = async (dir, dest) => {
  await mkdir(dest, { recursive: true });
  await Promise.all(COLLECTIONS.filter((c) => existsSync(join(dir, `${c}.json`)))
    .map((c) => cp(join(dir, `${c}.json`), join(dest, `${c}.json`))));
};

const snapshotOnce = async (dir, day) => {
  const root = join(dir, 'snapshots');
  if (existsSync(join(root, day))) return;
  await copyCollections(dir, join(root, day));
  const old = snapshotsToPrune(await readdir(root), SNAPSHOT_DAYS);
  await Promise.all(old.map((d) => rm(join(root, d), { recursive: true, force: true })));
};

const serialQueue = () => {
  const tails = new Map();
  return (key, task) => {
    const run = (tails.get(key) ?? Promise.resolve()).catch(() => {}).then(task);
    tails.set(key, run);
    return run;
  };
};

// Compare-and-swap (T14 M4): ifUpdated is the stamp of the copy the writer read — its rev (a fresh id per write) or, for a
// document without one, its updatedAt — or 'none' when it saw no such doc.
const stampOf = (list, id) => { const d = list.find((x) => x.id === id); return d ? String(d.rev ?? d.updatedAt ?? '') : 'none'; };
const conflict = () => Object.assign(new Error('the document changed since it was read'), { code: 'CONFLICT' });
const guarded = (list, doc, ifUpdated) => {
  if (ifUpdated !== undefined && stampOf(list, doc.id) !== ifUpdated) throw conflict();
  return upsert(list, doc);
};

export const createFsStore = ({ dir, today, stamp = () => new Date().toISOString().replace(/[:.]/g, '-') }) => {
  const queue = serialQueue();
  const enqueue = (_name, task) => queue('data', task);
  const file = (name) => join(dir, `${name}.json`);
  const prepare = async () => { await mkdir(dir, { recursive: true }); await snapshotOnce(dir, today()); };
  const mutate = (name, change) => enqueue(name, async () => {
    await prepare();
    const next = change(await readJson(file(name)));
    await writeAtomic(file(name), next);
    return next;
  });
  const clear = (name) => enqueue(name, async () => {
    await prepare();
    await copyCollections(dir, join(dir, 'trash', stamp()));
    await writeAtomic(file(name), []);
    return [];
  });
  // A named copy of every collection (before an import), then the plan lists written one by one.
  const snapshot = async (label) => {
    await prepare();
    const name = `${label}-${stamp()}`;
    await copyCollections(dir, join(dir, 'snapshots', name));
    return name;
  };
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
    snapshot: (label) => enqueue('data', () => snapshot(label)),
    replaceAll,
    list: (name) => enqueue(name, () => readJson(file(name))),
    put: (name, doc, { ifUpdated } = {}) => mutate(name, (list) => guarded(list, doc, ifUpdated)),
    remove: (name, id) => mutate(name, (list) => removeById(list, id)),
    clear,
  };
};
