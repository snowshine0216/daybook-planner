// Pure minute-precision time helpers shared by tasks, timelines, free time, scheduler and coach.
export const DAY_MINUTES = 1440;
export const MIN_DURATION = 5;
export const MAX_DURATION = 720;
export const SNAP_MIN = 15;

const pad = (n) => String(n).padStart(2, '0');
const CLOCK_RE = /^(\d{1,2}):(\d{2})$/;

export const parseClock = (str) => {
  if (typeof str !== 'string') return null;
  const m = str.trim().match(CLOCK_RE);
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  if (h === 24 && min === 0) return DAY_MINUTES;
  return h >= 0 && h <= 23 && min >= 0 && min <= 59 ? h * 60 + min : null;
};

export const formatMin = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const formatRangeMin = (startMin, durationMin) => `${formatMin(startMin)}–${formatMin(startMin + durationMin)}`;

export const formatDuration = (min) => {
  const m = Math.max(1, Math.round(Number(min) || 0));
  const [h, r] = [Math.floor(m / 60), m % 60];
  if (!h) return `${r}m`;
  return r ? `${h}h ${r}m` : `${h}h`;
};

export const clampDurationMin = (durationMin, startMin = null) => {
  const max = Number.isInteger(startMin) ? Math.min(MAX_DURATION, Math.max(1, DAY_MINUTES - startMin)) : MAX_DURATION;
  const lo = Math.min(MIN_DURATION, max);
  const n = Math.round(Number(durationMin));
  return Number.isFinite(n) && n > 0 ? Math.min(Math.max(n, lo), max) : Math.min(60, max);
};

export const minToHours = (min) => Math.round((min / 60) * 100) / 100;
export const snapMin = (min, step = SNAP_MIN) => Math.round(min / step) * step;

export const isTimedItem = (item) => Boolean(item) && (Number.isInteger(item.startMin) || Number.isInteger(item.slot));

export const itemStartMin = (item) => {
  if (Number.isInteger(item?.startMin)) return item.startMin;
  return Number.isInteger(item?.slot) ? item.slot * 60 : null;
};

export const itemDurationMin = (item) => {
  const start = itemStartMin(item);
  if (Number.isInteger(item?.durationMin)) return clampDurationMin(item.durationMin, start);
  const raw = Number(item?.hours);
  return clampDurationMin(Number.isFinite(raw) && raw > 0 ? Math.round(raw * 60) : 60, start);
};

export const itemEndMin = (item) => {
  const start = itemStartMin(item);
  return start === null ? null : start + itemDurationMin(item);
};
