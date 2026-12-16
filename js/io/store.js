// Storage adapters (I/O boundary). Both expose subscribe / put / remove.
export const COLLECTIONS = Object.freeze(['items', 'notes', 'goals', 'reviews', 'pursuits', 'availability', 'milestones', 'weekTargets', 'roadmaps', 'chats', 'briefs', 'settings']);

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

const enc = encodeURIComponent;

// Named listener sets: add returns an unsubscribe; each calls every listener of a name.
const channel = () => {
  const fns = new Map();
  return {
    add: (name, fn) => { fns.set(name, [...(fns.get(name) ?? []), fn]); return () => fns.set(name, fns.get(name).filter((f) => f !== fn)); },
    each: (name, ...args) => (fns.get(name) ?? []).forEach((fn) => fn(...args)),
  };
};

const loader = (fetchFn, cache, emit) => async (name) => {
  const res = await fetchFn(`/api/data/${enc(name)}`);
  if (!res.ok) throw new Error(`load ${name} failed (${res.status})`);
  cache.set(name, await res.json());
  emit(name);
};

// Optimistic write: update listeners first; on failure report the error and reload the truth.
// Requests for one document go out one at a time, in order, so an older save can't land last.
const writer = ({ fetchFn, cache, emit, errors, reload }) => {
  const enqueue = serialQueue();
  const send = async (name, url, init) => {
    const res = await fetchFn(url, { ...init, headers: { 'content-type': 'application/json' } }).catch((e) => ({ ok: false, error: e }));
    if (res.ok) return;
    const err = res.error ?? new Error(`save to ${name} failed (${res.status})`);
    errors.each(name, err);
    await reload(name).catch(() => {});
    throw err;
  };
  return (name, next, url, init) => {
    cache.set(name, next);
    emit(name);
    return enqueue(url, () => send(name, url, init));
  };
};

// Local server store: same subscribe / put / remove interface, data lives in daybook-planner/data via /api/data.
export const createServerStore = (fetchFn) => {
  const cache = new Map();
  const data = channel();
  const errors = channel();
  const emit = (name) => data.each(name, cache.get(name) ?? [], false);
  const reload = loader(fetchFn, cache, emit);
  const write = writer({ fetchFn, cache, emit, errors, reload });
  const url = (name, id) => `/api/data/${enc(name)}/${enc(id)}`;
  return {
    kind: 'server',
    subscribe: (name, onData, onError) => {
      if (onError) errors.add(name, onError);
      reload(name).catch((e) => onError?.(e));
      return data.add(name, onData);
    },
    put: (name, doc) => write(name, [...(cache.get(name) ?? []).filter((d) => d.id !== doc.id), doc], url(name, doc.id), { method: 'PUT', body: JSON.stringify(doc) }),
    refresh: (names) => names.forEach((n) => reload(n).catch((e) => errors.each(n, e))), // after a server-side replace (T8)
    remove: (name, id) => write(name, (cache.get(name) ?? []).filter((d) => d.id !== id), url(name, id), { method: 'DELETE' }),
  };
};

const hasServer = async (fetchFn) => {
  try {
    const res = await fetchFn('/api/health', { signal: AbortSignal.timeout(1500) });
    return res.ok && (await res.json()).store === 'server';
  } catch { return false; }
};

const safeLocalStorage = (win) => { try { return win?.localStorage ?? null; } catch { return null; } };

// Prefer the local server (data on this Mac); then the artifact db; then this browser's storage.
export const openStore = async ({ fetchFn = globalThis.fetch, win = globalThis.window } = {}) => {
  if (fetchFn && await hasServer(fetchFn)) return { store: createServerStore(fetchFn), note: 'Saved on this Mac (daybook-planner/data)' };
  const use = win?.claude?.use;
  const db = use ? await win.claude.use('db').catch(() => null) : null;
  return db
    ? { store: createCloudStore(db), note: 'Saved to your Claude account' }
    : { store: createLocalStore(safeLocalStorage(win)), note: 'Saved in this browser only' };
};

export const openSample = async () => (window.claude?.use ? window.claude.use('sample').catch(() => null) : null);
