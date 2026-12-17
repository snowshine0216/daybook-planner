// Pure rules for the data API: which collections exist, how documents change, which snapshots to prune.
import { validDate } from '../js/lib/dates-check.js';
import { DAY_MINUTES, MAX_DURATION } from '../js/lib/time.js';

export const COLLECTIONS = Object.freeze(['items', 'notes', 'goals', 'reviews', 'pursuits', 'milestones', 'weekTargets', 'roadmaps', 'availability', 'briefs', 'chats', 'settings', 'recurrences']);
const NAMES = new Set(COLLECTIONS);
const ID_RE = /^[\w.@:-]{1,200}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** @param {string} name @returns {boolean} */
export const isCollection = (name) => NAMES.has(name);

/** @template {{ id: string }} T @param {readonly T[]} list @param {T} doc @returns {T[]} */
export const upsert = (list, doc) => (list.some((d) => d.id === doc.id)
  ? list.map((d) => (d.id === doc.id ? doc : d))
  : [...list, doc]);

/** @template {{ id: string }} T @param {readonly T[]} list @param {string} id @returns {T[]} */
export const removeById = (list, id) => list.filter((d) => d.id !== id);

/** @param {Record<string, any>} doc @returns {string | null} */
const itemError = (doc) => {
  if (doc.date !== undefined && doc.date !== null && !validDate(doc.date)) return 'item date must be YYYY-MM-DD or null';
  if (doc.startMin !== undefined && doc.startMin !== null && (!Number.isInteger(doc.startMin) || doc.startMin < 0 || doc.startMin >= DAY_MINUTES)) return 'item startMin must be integer 0-1439';
  if (doc.durationMin !== undefined && doc.durationMin !== null && (!Number.isInteger(doc.durationMin) || doc.durationMin < 1 || doc.durationMin > MAX_DURATION)) return 'item durationMin must be integer 1-720';
  if (Number.isInteger(doc.startMin) && Number.isInteger(doc.durationMin) && doc.startMin + doc.durationMin > DAY_MINUTES) return 'item durationMin crosses midnight';
  if (doc.slot !== undefined && doc.slot !== null && (!Number.isInteger(doc.slot) || doc.slot < 0 || doc.slot > 23)) return 'item slot must be integer 0-23';
  if (doc.hours !== undefined && doc.hours !== null && (typeof doc.hours !== 'number' || !Number.isFinite(doc.hours) || doc.hours <= 0 || doc.hours > 24)) return 'item hours must be finite 0-24';
  return null;
};

/** @param {Record<string, any>} doc @param {string | null} collection @returns {string | null} */
const collectionError = (doc, collection) => {
  if (collection === 'items') return itemError(doc);
  if (collection === 'availability') {
    if (doc.byDay !== undefined && (!doc.byDay || typeof doc.byDay !== 'object' || Array.isArray(doc.byDay))) return 'availability byDay must be an object';
    if (doc.ranges !== undefined && !Array.isArray(doc.ranges)) return 'availability ranges must be an array';
  }
  if (collection === 'recurrences') {
    if (doc.startDate !== undefined && !validDate(doc.startDate)) return 'recurrence startDate must be YYYY-MM-DD';
    if (doc.startMin !== undefined && doc.startMin !== null && (!Number.isInteger(doc.startMin) || doc.startMin < 0 || doc.startMin >= DAY_MINUTES)) return 'recurrence startMin must be integer 0-1439';
  }
  return null;
};

/** @param {unknown} doc @param {string} id @param {string | null} [collection] @returns {string | null} */
export const docError = (doc, id, collection = null) => {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return 'body must be a JSON object';
  const rec = /** @type {Record<string, any>} */ (doc);
  if (rec.id !== id) return 'body id must match the URL id';
  if (!ID_RE.test(id) || id.includes('..')) return 'id must be 1-200 chars of letters, digits, _ . @ : -';
  return collectionError(rec, collection);
};

/** @param {readonly string[]} names @param {number} keep @returns {string[]} */
export const snapshotsToPrune = (names, keep) => {
  const days = names.filter((n) => DAY_RE.test(n)).sort();
  return days.slice(0, Math.max(days.length - keep, 0));
};

/** @param {string} s @returns {string | null} */
const decode = (s) => { try { return decodeURIComponent(s); } catch { return null; } };

/** @param {string} method @param {string} path @returns {{ op: 'list' | 'clear' | 'put' | 'remove', name: string, id?: string } | null} */
export const routeData = (method, path) => {
  const parts = String(path).split('?')[0].split('/').slice(3).map(decode);
  const [name, id, extra] = parts;
  if (!name || !isCollection(name) || extra !== undefined || id === null) return null;
  if (id === undefined) {
    if (method === 'GET') return { op: 'list', name };
    if (method === 'DELETE') return { op: 'clear', name };
    return null;
  }
  if (method === 'PUT') return { op: 'put', name, id };
  if (method === 'DELETE') return { op: 'remove', name, id };
  return null;
};

// Replace (T8, one-way door): only plan collections, each a list of documents with valid ids.
export const PLAN_COLLECTIONS = Object.freeze(['goals', 'milestones', 'pursuits', 'weekTargets', 'items']);
/** @param {any} body @returns {string | null} */
export const replaceError = (body) => {
  const lists = body?.collections;
  if (!lists || typeof lists !== 'object' || Array.isArray(lists)) return 'body must be {collections: {name: [documents]}}';
  const names = Object.keys(lists);
  const outside = names.find((n) => !PLAN_COLLECTIONS.includes(n));
  if (outside) return `${outside} is not a plan collection`;
  const absent = PLAN_COLLECTIONS.find((n) => !names.includes(n)); // a part replace would leave links to removed goals (T8 grade N4)
  if (absent) return `replace needs all of ${PLAN_COLLECTIONS.join(', ')}; ${absent} is missing`;
  const notList = names.find((n) => !Array.isArray(lists[n]));
  if (notList) return `${notList} must be a list`;
  const bad = names.flatMap((n) => lists[n].map((/** @type {any} */ d) => [n, typeof d?.id === 'string' ? docError(d, d.id, n) : 'every document needs an id']).filter((/** @type {any} */ [, e]) => e));
  if (bad.length) return `${bad[0][0]}: ${bad[0][1]}`;
  const twice = names.find((n) => new Set(lists[n].map((/** @type {any} */ d) => d.id)).size !== lists[n].length);
  return twice ? `${twice}: an id is used twice` : null;
};
