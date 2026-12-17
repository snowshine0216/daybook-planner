// Intake (pure): free-text goals → draft pursuits (one-off or recurring). The LLM proposes; this code keeps links
// honest (only URLs that appear in the user's text, copied verbatim) and flags gaps instead of guessing.
import { KINDS, CADENCES, normalizePursuit } from './pursuits.js';
import { validDate } from './dates-check.js';
import { daysBetween } from './dates.js';
import { extractLinks } from './links.js';
import { honestLinks, dedupeLinks, attachLeftovers } from './intake-links.js';

export const INTAKE_VERSION = 'intake@2';
export const extractUrls = extractLinks;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayName = (d) => WEEKDAYS[new Date(`${d}T12:00:00Z`).getUTCDay()];
const MAX_DAY = 12;

const SYSTEM = [
  'You turn a person\'s free-text list of goals (English or Chinese) into pursuits they can schedule.',
  'Return JSON only: {"pursuits":[{"kind":"' + KINDS.join('|') + '","title":"short, in the user\'s language","scheduleType":"one_off|recurring",',
  '"effortHours":integer total hours (for one_off),"deadline":"YYYY-MM-DD" or null,"minSession":integer hours,"maxSession":integer hours,',
  '"recurrence":{"cadence":"' + CADENCES.join('|') + '","days":[0..6 optional],"timesPerWeek":1..7 optional,"sessionMinutes":multiple of 15 (15..720)} (for recurring only),',
  '"resources":[links],"prerequisites":[titles of other pursuits in this list that must be done first],"assumptions":"one sentence"}]}',
  'Rules: one pursuit per distinct goal; keep the user\'s order.',
  'Recurring habits: when the user says every day / daily / weekdays / 每日 / 每天 / 每周N次, set scheduleType:"recurring" with recurrence and deadline:null unless an end date is given. Round sessionMinutes to a 15-min step (e.g. 30 min → 30, 20 min → 15 or 30, explain in assumptions).',
  'One-off goals: set scheduleType:"one_off", realistic integer effortHours, sessions 1-2h, and deadline resolved against today (no date → null; never invent one).',
  'Links: copy every URL from the text exactly, character for character, into the pursuit it belongs to. Never invent or "fix" a link.',
].join('\n');

export const buildIntakeMessages = (text, today) => [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: `Today is ${today} (${dayName(today)}).\n\nMy goals:\n${text}` },
];

const warn = (index, field, message, draftId = null) => ({ index, field, message, draftId });
const titleOf = (raw) => String(raw?.title ?? '').trim();
const dateOf = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}(T|$)/.test(d) ? d.slice(0, 10) : d);

const deadlineWarnings = (raw, deadline, today) => {
  if (raw.scheduleType === 'recurring') return validDate(deadline) && deadline < today ? [['deadline', `End date ${deadline} is in the past. Set a new one or leave blank.`]] : [];
  if (!validDate(deadline)) return [['deadline', 'No deadline given. Set one before saving.']];
  return deadline < today ? [['deadline', `Deadline ${deadline} is in the past. Set a new one.`]] : [];
};

const effortWarnings = (raw, deadline, today) => {
  if (raw.scheduleType === 'recurring') return [];
  const n = Number(raw.effortHours);
  if (!(Number.isFinite(n) && n >= 1)) return [['effortHours', 'No effort estimate. Set to 1h; please check.']];
  const h = Math.min(Math.round(n), 1000);
  const days = validDate(deadline) && deadline >= today ? daysBetween(today, deadline) + 1 : null;
  return [
    ...(n > 1000 ? [['effortHours', `${n}h is more than 1000h, so it was set to 1000h. Split it into smaller pursuits.`]] : []),
    ...(days && h > MAX_DAY * days ? [['effortHours', `${h}h by ${deadline} is more than ${MAX_DAY}h a day. Check the effort or the deadline.`]] : []),
  ];
};

const draftOf = (raw, k, text, today) => {
  const deadline = dateOf(raw.deadline);
  const late = !validDate(deadline) || deadline < today;
  const base = normalizePursuit({ ...raw, deadline: late ? null : deadline, resources: honestLinks(raw.resources, text).kept, prerequisites: [] });
  return { draftId: `d${k + 1}`, ...base, assumptions: String(raw.assumptions ?? '').slice(0, 300) };
};

const reaches = (edges, from, to) => {
  const walk = (id, seen) => id === to || (!seen.includes(id) && (edges[id] ?? []).some((n) => walk(n, [...seen, id])));
  return walk(from, []);
};

const resolvePrereqs = (entries, drafts) => entries.reduce((acc, { raw }, k) => {
  const me = drafts[k].draftId;
  const names = Array.isArray(raw.prerequisites) ? raw.prerequisites.map((n) => String(n).trim().toLowerCase()) : [];
  const found = names.map((n) => ({ n, id: drafts.find((d) => d.title.toLowerCase() === n || d.draftId === n)?.draftId ?? null }));
  const ids = found.filter((f) => f.id && f.id !== me).map((f) => f.id);
  const ok = ids.filter((id) => !reaches(acc.edges, id, me));
  const out = { ids: ok, unknown: found.filter((f) => !f.id).map((f) => f.n), cyclic: ids.filter((id) => !ok.includes(id)) };
  return { edges: { ...acc.edges, [me]: ok }, out: [...acc.out, out] };
}, { edges: {}, out: [] }).out;

const entryWarnings = (raw, k, drafts, pre, text, today) => {
  const d = drafts[k];
  const dupe = drafts.slice(0, k).some((x) => x.title.toLowerCase() === d.title.toLowerCase());
  return [...deadlineWarnings(raw, dateOf(raw.deadline), today), ...effortWarnings(raw, dateOf(raw.deadline), today),
    ...honestLinks(raw.resources, text).dropped.map((r) => ['resources', `Dropped a link that is not in your text: ${r}`]),
    ...pre[k].unknown.map((n) => ['prerequisites', `Unknown prerequisite "${n}" was dropped.`]),
    ...pre[k].cyclic.map((id) => ['prerequisites', `"${d.title}" after "${drafts.find((x) => x.draftId === id)?.title}" would make a loop; dropped.`]),
    ...(dupe ? [['title', `Two rows are called "${d.title}". Rename one so links and order stay clear.`]] : [])];
};

export const parseIntake = (json, { text, today }) => {
  const list = json?.pursuits;
  if (!Array.isArray(list)) return { drafts: [], warnings: [warn(null, 'shape', 'The model did not return a list of pursuits.')] };
  const entries = list.map((raw, index) => ({ raw: raw ?? {}, index })).filter((e) => titleOf(e.raw));
  const plain = entries.map((e, k) => ({ ...draftOf(e.raw, k, text, today), index: e.index }));
  const pre = resolvePrereqs(entries, plain);
  const drafts = plain.map((d, k) => ({ ...d, prerequisites: pre[k].ids }));
  const own = list.flatMap((raw, index) => {
    const k = entries.findIndex((e) => e.index === index);
    if (k < 0) return [warn(index, 'title', 'An entry without a title was dropped.')];
    return entryWarnings(raw ?? {}, k, drafts, pre, text, today).map(([field, message]) => warn(index, field, message, drafts[k].draftId));
  });
  const deduped = dedupeLinks(drafts, text);
  const attached = attachLeftovers(deduped.drafts, text);
  return { drafts: attached.drafts, warnings: [...own, ...deduped.warnings, ...attached.warnings] };
};

const COMPARED = ['kind', 'title', 'scheduleType', 'recurrence', 'effortHours', 'deadline', 'minSession', 'maxSession', 'resources'];
const changed = (a, b) => { const [x, y] = [normalizePursuit(a), normalizePursuit(b)]; return COMPARED.filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])); };

export const reviewOutcome = (proposed, saved) => {
  const byId = Object.fromEntries(proposed.map((d) => [d.draftId, d]));
  const kept = saved.filter((s) => byId[s.draftId]);
  const diffs = kept.map((s) => changed(byId[s.draftId], s));
  const fields = diffs.flat().reduce((acc, k) => ({ ...acc, [k]: (acc[k] ?? 0) + 1 }), {});
  return { proposed: proposed.length, saved: saved.length, dropped: proposed.length - kept.length, added: saved.length - kept.length,
    edited: diffs.filter((d) => d.length).length, fields };
};
