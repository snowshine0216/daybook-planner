// Pure thought/journal operations and recall search.
import { addDays, addMonths } from './dates.js';
import { kindOf, cleanLink } from './notebook.js';

export const MOODS = Object.freeze(['Low', 'Meh', 'OK', 'Good', 'Great']);

export const parseTags = (text) =>
  [...new Set([...String(text).matchAll(/#([\p{L}\p{N}_-]+)/gu)].map((m) => m[1].toLowerCase()))];

// kind (thought/learning/question) and link ({type: goal|pursuit|item, id}) are additive fields (T11).
export const newNote = ({ text, date, mood = null, kind, link = null }, now, id) => ({
  id,
  text: String(text).trim(),
  date,
  mood: Number.isInteger(mood) ? mood : null,
  kind: kindOf({ kind }),
  link: cleanLink(link),
  tags: parseTags(text),
  createdAt: now,
  updatedAt: now,
});

// Omitted kind / link keep the note's own.
export const editNote = (note, text, now, { kind = note.kind, link = note.link } = {}) => ({
  ...note, text: String(text).trim(), kind: kindOf({ kind }), link: cleanLink(link), tags: parseTags(text), updatedAt: now,
});

const byCreated = (a, b) => String(a.createdAt).localeCompare(String(b.createdAt));
export const notesOn = (notes, key) => notes.filter((n) => n.date === key).sort(byCreated);
export const notesBetween = (notes, range) =>
  notes.filter((n) => n.date >= range.start && n.date <= range.end).sort(byCreated);

export const allTags = (notes) => {
  const counts = notes.flatMap((n) => n.tags ?? []).reduce((acc, t) => ({ ...acc, [t]: (acc[t] ?? 0) + 1 }), {});
  return Object.entries(counts)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
};

export const filterNotes = (notes, { tag, query }) => {
  const q = String(query ?? '').trim().toLowerCase();
  return notes
    .filter((n) => !tag || (n.tags ?? []).includes(tag))
    .filter((n) => !q || n.text.toLowerCase().includes(q));
};

export const onThisDay = (notes, today) => [
  ['A week ago', addDays(today, -7)],
  ['A month ago', addMonths(today, -1)],
  ['A year ago', addMonths(today, -12)],
]
  .map(([label, key]) => ({ label, key, notes: notesOn(notes, key) }))
  .filter((g) => g.notes.length > 0);

const matcher = (q) => (...texts) => texts.some((t) => String(t ?? '').toLowerCase().includes(q));

export const recall = (query, { items, notes, reviews }) => {
  const q = String(query ?? '').trim().toLowerCase();
  if (q.length < 2) return [];
  const hit = matcher(q);
  const tasks = items
    .filter((i) => hit(i.title, i.notes, ...(i.defers ?? []).map((d) => d.reason)))
    .map((i) => ({ kind: 'task', id: i.id, date: i.date, text: i.title, status: i.status }));
  const thoughts = notes.filter((n) => hit(n.text)).map((n) => ({ kind: kindOf(n), id: n.id, date: n.date, text: n.text }));
  const refl = reviews
    .filter((r) => hit(r.wins, r.blockers, r.focus, r.summary))
    .map((r) => ({ kind: 'review', id: r.id, date: r.start, text: [r.wins, r.blockers, r.focus].filter(Boolean).join(' / ') || r.summary }));
  return [...tasks, ...thoughts, ...refl]
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
    .slice(0, 40);
};
