// Proactive briefs (T14, pure): which brief is due and the once-per-period guard. A brief record's id is its period:
// morning:<date>, evening:<date>, weekly:<ISO week>. A pending record taken more than 3 minutes ago is due again.
import { weekday, addDays } from './dates.js';
import { weekKeyOf } from './roadmap-weeks.js';

export const KINDS = Object.freeze(['morning', 'evening', 'weekly']);
// Morning from 06:00 until the evening brief takes over at 21:00; the check-in on Sundays from 06:00.
const HOURS = { morning: [6, 21], evening: [21, 24], weekly: [6, 24] };
export const STALE_MS = 3 * 60 * 1000;

export const periodOf = (kind, today) => (kind === 'weekly' ? weekKeyOf(today) : today);
export const briefId = (kind, today) => `${kind}:${periodOf(kind, today)}`;

const inTime = (kind, { today, nowHour }) => nowHour >= HOURS[kind][0] && nowHour < HOURS[kind][1] && (kind !== 'weekly' || weekday(today) === 6);
// A record holds its period unless it is a pending one left behind more than 3 minutes ago (shared with `npm run brief`).
export const isTaken = (b, nowMs) => Boolean(b) && !(b.status === 'pending' && nowMs - Date.parse(b.startedAt) > STALE_MS);

export const dueBriefs = (briefs, clock, enabled = {}) => KINDS
  .filter((k) => enabled[k] !== false && inTime(k, clock))
  .filter((k) => !isTaken(briefs.find((b) => b.id === briefId(k, clock.today)), clock.nowMs));

// What the Day view shows for today: its morning and evening briefs, then this week's check-in.
// On Monday, last week's check-in stays while its proposal waits to be applied (T14 grade N2).
const lastCheckin = (briefs, today) => (weekday(today) === 0 ? briefs.find((b) => b.id === briefId('weekly', addDays(today, -1)) && b.proposal?.status === 'proposed') : null);
export const briefsFor = (briefs, today) => [...KINDS.map((k) => briefs.find((b) => b.id === briefId(k, today))), lastCheckin(briefs, today)].filter(Boolean);

// The pending record already carries the facts (code), so the card shows them at once and only the written part arrives later.
export const pendingBrief = (kind, today, now, model, facts = null) => ({ id: briefId(kind, today), kind, period: periodOf(kind, today), status: 'pending', model,
  startedAt: now, updatedAt: now, ...(facts ? { facts } : {}) });

// The Settings switches (record id 'proactive' in the settings collection); a missing switch is on.
export const proactiveOf = (settings = []) => {
  const r = settings.find((x) => x.id === 'proactive') ?? {};
  return Object.fromEntries(KINDS.map((k) => [k, r[k] !== false]));
};
