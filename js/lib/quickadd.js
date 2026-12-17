// Parse "Draft plan @14 #health", "Read @9:30-10:00", or "Vocab @14:15 25m #growth".
import { CATEGORIES } from './model.js';
import { DAY_MINUTES, clampDurationMin, minToHours } from './time.js';

const TIME_RE = /(^|\s)@(\d{1,2})(?::(\d{2}))?(?:-(\d{1,2})(?::(\d{2}))?)?(?=\s|$)/;
const DUR_RE = /(^|\s)(?:(\d+)h(?:(\d+)m)?|(\d+(?:\.\d+)?)h|(\d+)(?:min|m))(?=\s|$)/i;
const CAT_RE = new RegExp(`(^|\\s)#(${CATEGORIES.map((c) => c.id).join('|')})(?=\\s|$)`, 'i');

const toMin = (h, m = '0') => {
  const [hh, mm] = [Number(h), Number(m)];
  if (hh === 24 && mm === 0) return DAY_MINUTES;
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 ? hh * 60 + mm : null;
};

const parseTime = (text) => {
  const m = text.match(TIME_RE);
  if (!m) return { startMin: null, endMin: null, rest: text };
  const start = toMin(m[2], m[3] ?? '0');
  const end = m[4] === undefined ? null : toMin(m[4], m[5] ?? '0');
  if (start === null || start >= DAY_MINUTES || (m[4] !== undefined && (end === null || end <= start))) {
    return { startMin: null, endMin: null, rest: text };
  }
  return { startMin: start, endMin: end, rest: text.replace(m[0], m[1]) };
};

const parseDuration = (text) => {
  const m = text.match(DUR_RE);
  if (!m) return { durationMin: null, rest: text };
  const mins = m[2] !== undefined ? Number(m[2]) * 60 + Number(m[3] ?? 0)
    : m[4] !== undefined ? Math.round(Number(m[4]) * 60) : Number(m[5]);
  if (!(mins > 0 && mins <= 720)) return { durationMin: null, rest: text };
  return { durationMin: mins, rest: text.replace(m[0], m[1]) };
};

const parseCategory = (text) => {
  const m = text.match(CAT_RE);
  return m ? { category: m[2].toLowerCase(), rest: text.replace(m[0], m[1]) } : { category: null, rest: text };
};

export const parseQuickAdd = (text) => {
  const t = parseTime(String(text));
  const d = t.startMin !== null && t.endMin === null ? parseDuration(t.rest) : { durationMin: null, rest: t.rest };
  const c = parseCategory(d.rest);
  const rawDur = t.endMin !== null ? t.endMin - t.startMin : d.durationMin;
  const durationMin = rawDur === null ? null : clampDurationMin(rawDur, t.startMin);
  return {
    title: c.rest.replace(/\s+/g, ' ').trim(),
    slot: t.startMin === null ? null : Math.floor(t.startMin / 60),
    startMin: t.startMin,
    hours: durationMin === null ? null : minToHours(durationMin),
    durationMin,
    category: c.category,
  };
};
