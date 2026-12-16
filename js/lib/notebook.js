// Notebook (T11): note kinds and links to a goal, pursuit or task. Pure; notes without kind/link read as unlinked thoughts.

export const KINDS = Object.freeze(['thought', 'learning', 'question']);
const LINK_TYPES = Object.freeze(['goal', 'pursuit', 'item']);

export const kindOf = (n) => (KINDS.includes(n?.kind) ? n.kind : 'thought');

export const cleanLink = (link) =>
  (LINK_TYPES.includes(link?.type) && typeof link.id === 'string' && link.id ? { type: link.type, id: link.id } : null);

export const linkValue = (link) => (cleanLink(link) ? `${link.type}:${link.id}` : '');

export const parseLink = (value) => {
  const s = String(value ?? '');
  const at = s.indexOf(':');
  return at < 0 ? null : cleanLink({ type: s.slice(0, at), id: s.slice(at + 1) });
};

const outcomeGoals = (goals) => goals.filter((g) => g.kind === 'outcome');
const option = (type, label) => (d) => ({ value: `${type}:${d.id}`, label: label(d) });

// Choices for the link box: outcome goals, active pursuits and the day's tasks, plus the note's current link if it fell out.
export const linkTargets = ({ goals, pursuits, items }, date, current = null) => {
  const keep = (type) => (d) => current?.type === type && current.id === d.id;
  const groups = [
    ['Goals', outcomeGoals(goals).map(option('goal', (g) => g.title))],
    ['Pursuits', pursuits.filter((p) => p.status === 'active' || keep('pursuit')(p)).map(option('pursuit', (p) => p.title))],
    ['Tasks', items.filter((i) => i.date === date || keep('item')(i)).map(option('item', (i) => i.title))],
  ];
  return groups.filter(([, options]) => options.length).map(([group, options]) => ({ group, options }));
};

export const linkLabels = ({ goals, pursuits, items }) => Object.fromEntries([
  ...goals.map((g) => [`goal:${g.id}`, `Goal · ${g.title}`]),
  ...pursuits.map((p) => [`pursuit:${p.id}`, `Pursuit · ${p.title}`]),
  ...items.map((i) => [`item:${i.id}`, `Task · ${i.title}`]),
]);

export const newestFirst = (a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt));

// Does this note belong to the goal: linked to it, to one of its pursuits, or to a task of one of them.
const belongsTo = (goal, { pursuits, items }) => {
  const ps = new Set(pursuits.filter((p) => p.goalId === goal.id).map((p) => p.id));
  const its = new Set(items.filter((i) => ps.has(i.pursuitId)).map((i) => i.id));
  return (n) => (n.link?.type === 'goal' && n.link.id === goal.id) || (n.link?.type === 'pursuit' && ps.has(n.link.id))
    || (n.link?.type === 'item' && its.has(n.link.id));
};

export const notesForGoal = (notes, goal, data) => notes.filter(belongsTo(goal, data)).toSorted(newestFirst);

const linkMatch = (link, data) => {
  if (!link) return () => true;
  if (link === 'none') return (n) => !cleanLink(n.link);
  const goal = parseLink(link);
  return goal?.type === 'goal' ? belongsTo(goal, data) : (n) => linkValue(n.link) === link;
};

// Notebook filters: kind, link ('' any · 'none' unlinked · 'goal:<id>' the goal and everything under it), tag, text.
export const filterNotebook = (notes, { kind, link, tag, query } = {}, data = { pursuits: [], items: [] }) => {
  const q = String(query ?? '').trim().toLowerCase();
  const inLink = linkMatch(link, data);
  return notes
    .filter((n) => !kind || kindOf(n) === kind)
    .filter(inLink)
    .filter((n) => !tag || (n.tags ?? []).includes(tag))
    .filter((n) => !q || String(n.text).toLowerCase().includes(q));
};

export const goalFilters = (goals) => outcomeGoals(goals).map((g) => ({ value: `goal:${g.id}`, label: g.title }));
