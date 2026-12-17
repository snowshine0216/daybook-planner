// Pure minute-precision time helpers shared by tasks, timelines, free time, scheduler and coach.
/** @typedef {number & { readonly __brand?: 'MinuteOfDay' }} MinuteOfDay */
/** @typedef {number & { readonly __brand?: 'DurationMin' }} DurationMin */
/** @typedef {{ startMin?: number | null, slot?: number | null, durationMin?: number | null, hours?: number | null }} TimedLike */

export const DAY_MINUTES = 1440;
export const MIN_DURATION = 5;
export const MAX_DURATION = 720;
export const SNAP_MIN = 15;

/** @param {number} n */
const pad = (n) => String(n).padStart(2, '0');
const CLOCK_RE = /^(\d{1,2}):(\d{2})$/;

/** @param {number} n @returns {MinuteOfDay} */
export const asMinuteOfDay = (n) => {
  if (!Number.isInteger(n) || n < 0 || n > DAY_MINUTES) throw new RangeError(`invalid minute of day: ${n}`);
  return /** @type {MinuteOfDay} */ (n);
};

/** @param {number} n @returns {DurationMin} */
export const asDurationMin = (n) => {
  if (!Number.isInteger(n) || n < 1 || n > MAX_DURATION) throw new RangeError(`invalid duration minutes: ${n}`);
  return /** @type {DurationMin} */ (n);
};

/** @param {unknown} str @returns {MinuteOfDay | null} */
export const parseClock = (str) => {
  if (typeof str !== 'string') return null;
  const m = str.trim().match(CLOCK_RE);
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  if (h === 24 && min === 0) return /** @type {MinuteOfDay} */ (DAY_MINUTES);
  return h >= 0 && h <= 23 && min >= 0 && min <= 59 ? /** @type {MinuteOfDay} */ (h * 60 + min) : null;
};

/** @param {number} min @returns {string} */
export const formatMin = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
/** @param {number} startMin @param {number} durationMin @returns {string} */
export const formatRangeMin = (startMin, durationMin) => `${formatMin(startMin)}–${formatMin(startMin + durationMin)}`;

/** @param {number} min @returns {string} */
export const formatDuration = (min) => {
  const m = Math.max(1, Math.round(Number(min) || 0));
  const [h, r] = [Math.floor(m / 60), m % 60];
  if (!h) return `${r}m`;
  return r ? `${h}h ${r}m` : `${h}h`;
};

/** @param {number | null | undefined} durationMin @param {number | null} [startMin] @returns {number} */
export const clampDurationMin = (durationMin, startMin = null) => {
  const max = Number.isInteger(startMin) ? Math.min(MAX_DURATION, Math.max(1, DAY_MINUTES - /** @type {number} */ (startMin))) : MAX_DURATION;
  const lo = Math.min(MIN_DURATION, max);
  const n = Math.round(Number(durationMin));
  return Number.isFinite(n) && n > 0 ? Math.min(Math.max(n, lo), max) : Math.min(60, max);
};

/** @param {number} min @returns {number} */
export const minToHours = (min) => Math.round((min / 60) * 100) / 100;
/** @param {number} min @param {number} [step] @returns {number} */
export const snapMin = (min, step = SNAP_MIN) => Math.round(min / step) * step;

/** @param {TimedLike | null | undefined} item @returns {boolean} */
export const isTimedItem = (item) => Boolean(item) && (Number.isInteger(item?.startMin) || Number.isInteger(item?.slot));

/** @param {TimedLike | null | undefined} item @returns {number | null} */
export const itemStartMin = (item) => {
  if (Number.isInteger(item?.startMin)) return /** @type {number} */ (item?.startMin);
  return Number.isInteger(item?.slot) ? /** @type {number} */ (item?.slot) * 60 : null;
};

/** @param {TimedLike | null | undefined} item @returns {number} */
export const itemDurationMin = (item) => {
  const start = itemStartMin(item);
  if (Number.isInteger(item?.durationMin)) return clampDurationMin(item?.durationMin, start);
  const raw = Number(item?.hours);
  return clampDurationMin(Number.isFinite(raw) && raw > 0 ? Math.round(raw * 60) : 60, start);
};

/** @param {TimedLike | null | undefined} item @returns {number | null} */
export const itemEndMin = (item) => {
  const start = itemStartMin(item);
  return start === null ? null : start + itemDurationMin(item);
};
