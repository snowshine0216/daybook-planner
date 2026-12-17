// Canonical block & pursuit minute helpers shared by schedule validator, greedy fallback, prompt and plan UI.
import { DAY_MINUTES, SNAP_MIN, parseClock, formatMin, formatDuration, minToHours } from './time.js';
import { validDate } from './dates-check.js';

/** @typedef {import('./schedule-types.js').ScheduleBlock} ScheduleBlock */
/** @typedef {import('./schedule-types.js').BusyBlock} BusyBlock */
/** @typedef {import('./schedule-types.js').Pursuit} Pursuit */
/** @typedef {import('./schedule-types.js').UnscheduledEntry} UnscheduledEntry */

/** @param {any} b @returns {number | null} */
export const blockStartMin = (b) => {
  if (Number.isInteger(b?.startMin)) return b.startMin;
  if (typeof b?.start === 'string') return parseClock(b.start);
  return Number.isInteger(b?.slot) ? b.slot * 60 : null;
};

/** @param {any} b @returns {number | null} */
export const blockDurationMin = (b) => {
  if (Number.isInteger(b?.durationMin)) return b.durationMin;
  if (Number.isInteger(b?.minutes)) return b.minutes;
  if (Number.isInteger(b?.hours)) return b.hours * 60;
  return null;
};

/** @param {any} b @returns {number | null} */
export const blockEndMin = (b) => {
  const [s, d] = [blockStartMin(b), blockDurationMin(b)];
  return s === null || d === null ? null : s + d;
};

/** @param {number | null} n @param {number} [step] @returns {n is number} */
const isStep = (n, step = SNAP_MIN) => Number.isInteger(n) && /** @type {number} */ (n) % step === 0;

/** @param {any} b @returns {boolean} */
export const blockShapeValid = (b) => {
  const [s, d] = [blockStartMin(b), blockDurationMin(b)];
  return typeof b?.pursuitId === 'string' && validDate(b.date) && isStep(s) && isStep(d)
    && s >= 0 && d >= SNAP_MIN && d <= 720 && s + d <= DAY_MINUTES;
};

/** @param {any} b @returns {boolean} */
export const busyShapeValid = (b) => {
  const [s, d] = [blockStartMin(b), blockDurationMin(b)];
  return validDate(b?.date) && Number.isInteger(s) && Number.isInteger(d)
    && /** @type {number} */ (s) >= 0 && /** @type {number} */ (d) >= 1 && /** @type {number} */ (s) + /** @type {number} */ (d) <= DAY_MINUTES;
};

/** @param {any} a @param {any} b @returns {boolean} */
export const blockSame = (a, b) => a?.pursuitId === b?.pursuitId && a?.date === b?.date
  && blockStartMin(a) === blockStartMin(b) && blockDurationMin(a) === blockDurationMin(b);

/** @param {ScheduleBlock | BusyBlock} a @param {ScheduleBlock | BusyBlock} b @returns {boolean} */
export const blockOverlaps = (a, b) => {
  const [sa, ea, sb, eb] = [blockStartMin(a), blockEndMin(a), blockStartMin(b), blockEndMin(b)];
  return a.date === b.date && sa !== null && ea !== null && sb !== null && eb !== null && sa < eb && sb < ea;
};

/** @param {ScheduleBlock} b @returns {string} */
export const blockLabel = (b) => `${b.pursuitId} ${b.date} ${formatMin(blockStartMin(b) ?? 0)}+${formatDuration(blockDurationMin(b) ?? 0)}`;

/** @param {Pursuit | null | undefined} p @returns {boolean} */
export const isRecurringPursuit = (p) => p?.scheduleType === 'recurring';

/** @param {Pursuit} p @returns {number} */
export const pursuitNeededMin = (p) => {
  if (isRecurringPursuit(p)) {
    const count = p.cadence === 'weekly' ? (p.timesPerWeek ?? 0) : (p.requiredDates?.length ?? 0);
    return count * (p.sessionMinutes ?? 60);
  }
  return Number.isInteger(p.effortMinutes) ? /** @type {number} */ (p.effortMinutes) : (p.effortHours ?? 0) * 60;
};

/** @param {Pursuit} p @returns {[number, number]} */
export const pursuitSessionLimits = (p) => (isRecurringPursuit(p)
  ? [p.sessionMinutes ?? 60, p.sessionMinutes ?? 60]
  : [Number.isInteger(p.minSessionMinutes) ? /** @type {number} */ (p.minSessionMinutes) : (p.minSession ?? 1) * 60,
    Number.isInteger(p.maxSessionMinutes) ? /** @type {number} */ (p.maxSessionMinutes) : (p.maxSession ?? 12) * 60]);

/** @param {UnscheduledEntry | null | undefined} u @returns {number | null} */
export const shortMinutes = (u) => {
  if (Number.isInteger(u?.minutes) && /** @type {number} */ (u?.minutes) >= 0) return /** @type {number} */ (u?.minutes);
  if (Number.isInteger(u?.hours) && /** @type {number} */ (u?.hours) >= 0) return /** @type {number} */ (u?.hours) * 60;
  return null;
};

/** @param {string} pursuitId @param {string} date @param {number} startMin @param {number} durationMin @param {boolean} legacy @returns {ScheduleBlock} */
export const formatBlockOut = (pursuitId, date, startMin, durationMin, legacy) => {
  if (legacy && startMin % 60 === 0 && durationMin % 60 === 0) {
    return { pursuitId, date, slot: startMin / 60, hours: durationMin / 60 };
  }
  return {
    pursuitId, date, slot: Math.floor(startMin / 60), hours: minToHours(durationMin),
    start: formatMin(startMin), minutes: durationMin, startMin, durationMin,
  };
};
