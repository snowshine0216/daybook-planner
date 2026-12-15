// Storage adapters (I/O boundary). Both expose subscribe / put / remove.
export const COLLECTIONS = Object.freeze(['items', 'notes', 'goals', 'reviews']);

// One write at a time per document.
const serialQueue = () => {
  const tails = new Map();
  return (key, task) => {
    const run = (tails.get(key) ?? Promise.resolve()).catch(() => {}).then(task);
    tails.set(key, run);
    run.finally(() => { if (tails.get(key) === run) tails.delete(key); }).catch(() => {});
    return run;
  };
};

const plain = ({ id, ...rest }) => JSON.parse(JSON.stringify(rest));

export const createCloudStore = (db) => {
  const enqueue = serialQueue();
  return {
    kind: 'cloud',
    subscribe: (name, onData, onError) => db.collection(name).onSnapshot(
      (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id })), snap.metadata.fromCache),
      onError,
    ),
    put: (name, doc) => enqueue(`${name}/${doc.id}`, () => db.collection(name).doc(doc.id).set(plain(doc))),
    remove: (name, id) => enqueue(`${name}/${id}`, () => db.collection(name).doc(id).delete()),
  };
};

export const createLocalStore = (storage, key = 'daybook.v1') => {
  const load = () => { try { return JSON.parse(storage?.getItem(key) ?? '{}') ?? {}; } catch { return {}; } };
  const persist = (value) => { try { storage?.setItem(key, JSON.stringify(value)); } catch { /* memory only */ } };
  const listeners = new Map(COLLECTIONS.map((n) => [n, new Set()]));
  let data = load();
  const emit = (name) => listeners.get(name).forEach((fn) => fn(data[name] ?? [], false));
  const write = (name, list) => { data = { ...data, [name]: list }; persist(data); emit(name); return Promise.resolve(); };
  return {
    kind: 'local',
    subscribe: (name, onData) => {
      listeners.get(name).add(onData);
      queueMicrotask(() => onData(data[name] ?? [], false));
      return () => listeners.get(name).delete(onData);
    },
    put: (name, doc) => write(name, [...(data[name] ?? []).filter((d) => d.id !== doc.id), doc]),
    remove: (name, id) => write(name, (data[name] ?? []).filter((d) => d.id !== id)),
  };
};

const safeLocalStorage = () => { try { return window.localStorage; } catch { return null; } };

// Prefer the artifact db; fall back to this browser's storage.
export const openStore = async () => {
  const use = window.claude?.use;
  const db = use ? await window.claude.use('db').catch(() => null) : null;
  return db
    ? { store: createCloudStore(db), note: 'Saved to your Claude account' }
    : { store: createLocalStore(safeLocalStorage()), note: 'Saved in this browser only' };
};

export const openSample = async () => (window.claude?.use ? window.claude.use('sample').catch(() => null) : null);
