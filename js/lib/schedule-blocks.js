// Canonical block & pursuit minute helpers shared by schedule validator, greedy fallback, prompt and plan UI.
import { DAY_MINUTES, SNAP_MIN, parseClock, formatMin, formatDuration, minToHours } from './time.js';
import { validDate } from './dates-check.js';

export const blockStartMin = (b) => {
  if (Number.isInteger(b?.startMin)) return b.startMin;
  if (typeof b?.start === 'string') return parseClock(b.start);
  return Number.isInteger(b?.slot) ? b.slot * 60 : null;
};

export const blockDurationMin = (b) => {
  if (Number.isInteger(b?.durationMin)) return b.durationMin;
  if (Number.isInteger(b?.minutes)) return b.minutes;
  if (Number.isInteger(b?.hours)) return b.hours * 60;
  return null;
};

export const blockEndMin = (b) => {
  const [s, d] = [blockStartMin(b), blockDurationMin(b)];
  return s === null || d === null ? null : s + d;
};

const isStep = (n, step = SNAP_MIN) => Number.isInteger(n) && n % step === 0;

export const blockShapeValid = (b) => {
  const [s, d] = [blockStartMin(b), blockDurationMin(b)];
  return typeof b?.pursuitId === 'string' && validDate(b.date) && isStep(s) && isStep(d)
    && s >= 0 && d >= SNAP_MIN && d <= 720 && s + d <= DAY_MINUTES;
};

export const busyShapeValid = (b) => {
  const [s, d] = [blockStartMin(b), blockDurationMin(b)];
  return validDate(b?.date) && Number.isInteger(s) && Number.isInteger(d) && s >= 0 && d >= 1 && s + d <= DAY_MINUTES;
};

export const blockSame = (a, b) => a?.pursuitId === b?.pursuitId && a?.date === b?.date
  && blockStartMin(a) === blockStartMin(b) && blockDurationMin(a) === blockDurationMin(b);

export const blockOverlaps = (a, b) => a.date === b.date && blockStartMin(a) < blockEndMin(b) && blockStartMin(b) < blockEndMin(a);

export const blockLabel = (b) => `${b.pursuitId} ${b.date} ${formatMin(blockStartMin(b))}+${formatDuration(blockDurationMin(b))}`;

export const isRecurringPursuit = (p) => p?.scheduleType === 'recurring';

export const pursuitNeededMin = (p) => {
  if (isRecurringPursuit(p)) {
    const count = p.cadence === 'weekly' ? (p.timesPerWeek ?? 0) : (p.requiredDates?.length ?? 0);
    return count * (p.sessionMinutes ?? 60);
  }
  return Number.isInteger(p.effortMinutes) ? p.effortMinutes : (p.effortHours ?? 0) * 60;
};

export const pursuitSessionLimits = (p) => (isRecurringPursuit(p)
  ? [p.sessionMinutes, p.sessionMinutes]
  : [Number.isInteger(p.minSessionMinutes) ? p.minSessionMinutes : (p.minSession ?? 1) * 60,
    Number.isInteger(p.maxSessionMinutes) ? p.maxSessionMinutes : (p.maxSession ?? 12) * 60]);

export const shortMinutes = (u) => {
  if (Number.isInteger(u?.minutes) && u.minutes >= 0) return u.minutes;
  if (Number.isInteger(u?.hours) && u.hours >= 0) return u.hours * 60;
  return null;
};

export const formatBlockOut = (pursuitId, date, startMin, durationMin, legacy) => {
  if (legacy && startMin % 60 === 0 && durationMin % 60 === 0) {
    return { pursuitId, date, slot: startMin / 60, hours: durationMin / 60 };
  }
  return {
    pursuitId, date, slot: Math.floor(startMin / 60), hours: minToHours(durationMin),
    start: formatMin(startMin), minutes: durationMin, startMin, durationMin,
  };
};
