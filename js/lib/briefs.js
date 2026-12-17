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

// A conditional write's stamp is the record's rev, a fresh id per write: times can repeat (two writes in one millisecond, a
// fixed clock), ids do not. Records written before rev existed fall back to updatedAt; 'none' = no record yet.
export const stampOf = (doc) => (doc ? String(doc.rev ?? doc.updatedAt ?? '') : 'none');

// A check-in whose proposal is applied (or mid apply / undo) holds the undo of the blocks: it is never rewritten (D5).
export const isLocked = (b) => ['applied', 'applying', 'undoing'].includes(b?.proposal?.status);

// Why `npm run brief` would not write this kind now under the app's rules (null = it may); --force skips this.
const WHEN = { morning: 'runs from 06:00 to 21:00', evening: 'runs from 21:00', weekly: 'runs on Sundays from 06:00' };
export const briefRefusal = (kind, briefs, clock, settings) => {
  const b = briefs.find((x) => x.id === briefId(kind, clock.today));
  if (isTaken(b, clock.nowMs)) return `already written (${b.status})`;
  if (!proactiveOf(settings)[kind]) return 'switched off in Settings';
  return inTime(kind, clock) ? null : WHEN[kind];
};

// What the Day view shows for today: its morning and evening briefs, then this week's check-in.
// Last week's check-in: on Monday it stays until undone or dismissed (T14 grade N2, third grade D10), so its Apply, Undo or
// reasons stay reachable; an interrupted apply / undo stays all week (fourth grade D15) until it is finished.
const lastShown = (status, today) => (weekday(today) === 0 ? !['undone', 'dismissed'].includes(status ?? 'undone') : ['applying', 'undoing'].includes(status));
const lastCheckin = (briefs, today) => briefs.find((b) => b.id === briefId('weekly', addDays(today, -7)) && lastShown(b.proposal?.status, today));
export const briefsFor = (briefs, today) => [...KINDS.map((k) => briefs.find((b) => b.id === briefId(k, today))), lastCheckin(briefs, today)].filter(Boolean);

// The pending record already carries the facts (code), so the card shows them at once and only the written part arrives later.
export const pendingBrief = (kind, today, now, model, facts = null) => ({ id: briefId(kind, today), kind, period: periodOf(kind, today), status: 'pending', model,
  startedAt: now, updatedAt: now, ...(facts ? { facts } : {}) });

// The Settings switches (record id 'proactive' in the settings collection); a missing switch is on.
export const proactiveOf = (settings = []) => {
  const r = settings.find((x) => x.id === 'proactive') ?? {};
  return Object.fromEntries(KINDS.map((k) => [k, r[k] !== false]));
};
