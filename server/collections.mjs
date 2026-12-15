// Pure rules for the data API: which collections exist, how documents change, which snapshots to prune.
export const COLLECTIONS = Object.freeze(['items', 'notes', 'goals', 'reviews', 'pursuits', 'milestones', 'weekTargets', 'roadmaps', 'availability', 'briefs', 'chats', 'settings']);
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
