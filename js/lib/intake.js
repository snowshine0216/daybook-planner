// Intake (pure): free-text goals → draft pursuits. The LLM proposes; this code keeps links honest
// (only URLs that appear in the user's text, copied verbatim) and flags gaps for the user instead of guessing.
import { KINDS, normalizePursuit } from './pursuits.js';
import { validDate } from './schedule-input.js';

export const INTAKE_VERSION = 'intake@1';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayName = (d) => WEEKDAYS[new Date(`${d}T12:00:00Z`).getUTCDay()];

const URL_RE = /https?:\/\/[^\s<>"'　-〿一-鿿＀-￯]+/g;
const TRAIL = /[.,;:!?'"]+$/;
const trimUrl = (u) => {
  const t = u.replace(TRAIL, '');
  return t.endsWith(')') && !t.includes('(') ? trimUrl(t.slice(0, -1)) : t;
};
export const extractUrls = (text) => [...new Set((String(text).match(URL_RE) ?? []).map(trimUrl))];

const SYSTEM = [
  'You turn a person\'s free-text list of goals (English or Chinese) into pursuits they can schedule.',
  'Return JSON only: {"pursuits":[{"kind":"' + KINDS.join('|') + '","title":"short, in the user\'s language",',
  '"effortHours":integer total hours of focused work,"deadline":"YYYY-MM-DD" or null,"minSession":integer hours,"maxSession":integer hours,',
  '"resources":[links],"prerequisites":[titles of other pursuits in this list that must be done first],"assumptions":"one sentence"}]}',
  'Rules: one pursuit per distinct goal; keep the user\'s order.',
  'Links: copy every URL from the text exactly, character for character, into the pursuit it belongs to. Never invent or "fix" a link.',
  'Deadlines: resolve relative dates ("next Friday", "下周五", "月底前") against today. No date given → null. Never invent one.',
  'Effort: a realistic estimate; say how you estimated it in "assumptions". Sessions: usually 1-2h; videos and reading 1-2h, practice 1h.',
].join('\n');

export const buildIntakeMessages = (text, today) => [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: `Today is ${today} (${dayName(today)}).\n\nMy goals:\n${text}` },
];

const warn = (index, field, message, draftId = null) => ({ index, field, message, draftId });
const titleOf = (raw) => String(raw?.title ?? '').trim();

const deadlineWarnings = (raw, today) => {
  if (!validDate(raw.deadline)) return [['deadline', 'No deadline given. Set one before saving.']];
  return raw.deadline < today ? [['deadline', `Deadline ${raw.deadline} is in the past. Set a new one.`]] : [];
};
const effortWarnings = (raw) => (Number.isFinite(Number(raw.effortHours)) && Number(raw.effortHours) >= 1 ? []
  : [['effortHours', 'No effort estimate. Set to 1h; please check.']]);
const linkWarnings = (raw, urls) => (Array.isArray(raw.resources) ? raw.resources : [])
  .filter((r) => !urls.includes(String(r).trim())).map((r) => ['resources', `Dropped a link that is not in your text: ${r}`]);

const draftOf = (raw, k, urls, today) => {
  const late = !validDate(raw.deadline) || raw.deadline < today;
  const resources = (Array.isArray(raw.resources) ? raw.resources : []).map((r) => String(r).trim()).filter((r) => urls.includes(r));
  const base = normalizePursuit({ ...raw, deadline: late ? null : raw.deadline, resources, prerequisites: [] });
  return { draftId: `d${k + 1}`, ...base, assumptions: String(raw.assumptions ?? '').slice(0, 300) };
};

const resolvePrereqs = (entries, drafts) => entries.map(({ raw }, k) => {
  const names = Array.isArray(raw.prerequisites) ? raw.prerequisites.map((n) => String(n).trim().toLowerCase()) : [];
  const ids = names.map((n) => drafts.find((d) => d.title.toLowerCase() === n || d.draftId === n)?.draftId ?? null);
  return { ids: ids.filter((id) => id && id !== drafts[k].draftId), unknown: names.filter((_, i) => !ids[i]) };
});

const tokens = (s) => new Set(String(s).toLowerCase().replace(URL_RE, ' ').match(/\p{Script=Han}|[\p{L}\p{N}]+/gu) ?? []);
const overlap = (a, b) => [...a].filter((t) => b.has(t)).length;

// Links the model left out go to the draft whose title best matches the line the link is on.
const attachLeftovers = (drafts, text, urls) => urls.filter((u) => !drafts.some((d) => d.resources.includes(u))).reduce((acc, url) => {
  const line = tokens(String(text).split('\n').find((l) => l.includes(url)) ?? '');
  const best = acc.drafts.reduce((b, d, i) => (overlap(line, tokens(d.title)) > overlap(line, tokens(acc.drafts[b].title)) ? i : b), 0);
  const target = acc.drafts[best];
  return { drafts: acc.drafts.map((d, i) => (i === best ? { ...d, resources: [...d.resources, url] } : d)),
    warnings: [...acc.warnings, warn(target.index, 'resources', `Attached ${url} from your text to "${target.title}".`, target.draftId)] };
}, { drafts, warnings: [] });

export const parseIntake = (json, { text, today }) => {
  const list = json?.pursuits;
  if (!Array.isArray(list)) return { drafts: [], warnings: [warn(null, 'shape', 'The model did not return a list of pursuits.')] };
  const urls = extractUrls(text);
  const entries = list.map((raw, index) => ({ raw: raw ?? {}, index })).filter((e) => titleOf(e.raw));
  const plain = entries.map((e, k) => ({ ...draftOf(e.raw, k, urls, today), index: e.index }));
  const pre = resolvePrereqs(entries, plain);
  const drafts = plain.map((d, k) => ({ ...d, prerequisites: pre[k].ids }));
  const own = list.flatMap((raw, index) => {
    const k = entries.findIndex((e) => e.index === index);
    if (k < 0) return [warn(index, 'title', 'An entry without a title was dropped.')];
    const found = [...deadlineWarnings(raw, today), ...effortWarnings(raw), ...linkWarnings(raw, urls),
      ...pre[k].unknown.map((n) => ['prerequisites', `Unknown prerequisite "${n}" was dropped.`])];
    return found.map(([field, message]) => warn(index, field, message, drafts[k].draftId));
  });
  const attached = drafts.length ? attachLeftovers(drafts, text, urls) : { drafts, warnings: [] };
  return { drafts: attached.drafts, warnings: [...own, ...attached.warnings] };
};

const COMPARED = ['kind', 'title', 'effortHours', 'deadline', 'minSession', 'maxSession', 'resources'];
const changed = (a, b) => COMPARED.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));

// What the user did with the drafts: written to the trace outcome so error analysis can see which fields the model gets wrong.
export const reviewOutcome = (proposed, saved) => {
  const byId = Object.fromEntries(proposed.map((d) => [d.draftId, d]));
  const kept = saved.filter((s) => byId[s.draftId]);
  const diffs = kept.map((s) => changed(byId[s.draftId], s));
  const fields = diffs.flat().reduce((acc, k) => ({ ...acc, [k]: (acc[k] ?? 0) + 1 }), {});
  return { proposed: proposed.length, saved: saved.length, dropped: proposed.length - kept.length, added: saved.length - kept.length,
    edited: diffs.filter((d) => d.length).length, fields };
};
