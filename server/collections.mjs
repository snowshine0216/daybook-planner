// Pure rules for the data API: which collections exist, how documents change, which snapshots to prune.
export const COLLECTIONS = Object.freeze(['items', 'notes', 'goals', 'reviews', 'pursuits', 'milestones', 'weekTargets', 'roadmaps', 'availability', 'briefs', 'chats', 'settings', 'recurrences']);
const NAMES = new Set(COLLECTIONS);
const ID_RE = /^[\w.@:-]{1,200}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const isCollection = (name) => NAMES.has(name);

export const upsert = (list, doc) => (list.some((d) => d.id === doc.id)
  ? list.map((d) => (d.id === doc.id ? doc : d))
  : [...list, doc]);

export const removeById = (list, id) => list.filter((d) => d.id !== id);

export const docError = (doc, id) => {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return 'body must be a JSON object';
  if (doc.id !== id) return 'body id must match the URL id';
  if (!ID_RE.test(id) || id.includes('..')) return 'id must be 1-200 chars of letters, digits, _ . @ : -';
  return null;
};

export const snapshotsToPrune = (names, keep) => {
  const days = names.filter((n) => DAY_RE.test(n)).sort();
  return days.slice(0, Math.max(days.length - keep, 0));
};

const decode = (s) => { try { return decodeURIComponent(s); } catch { return null; } };

export const routeData = (method, path) => {
  const parts = String(path).split('?')[0].split('/').slice(3).map(decode);
  const [name, id, extra] = parts;
  if (!isCollection(name) || extra !== undefined || id === null) return null;
  if (id === undefined) return { GET: { op: 'list', name }, DELETE: { op: 'clear', name } }[method] ?? null;
  return { PUT: { op: 'put', name, id }, DELETE: { op: 'remove', name, id } }[method] ?? null;
};

// Replace (T8, one-way door): only plan collections, each a list of documents with valid ids.
export const PLAN_COLLECTIONS = Object.freeze(['goals', 'milestones', 'pursuits', 'weekTargets', 'items']);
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
  const bad = names.flatMap((n) => lists[n].map((d) => [n, typeof d?.id === 'string' ? docError(d, d.id) : 'every document needs an id']).filter(([, e]) => e));
  if (bad.length) return `${bad[0][0]}: ${bad[0][1]}`;
  const twice = names.find((n) => new Set(lists[n].map((d) => d.id)).size !== lists[n].length);
  return twice ? `${twice}: an id is used twice` : null;
};
