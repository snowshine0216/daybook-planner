// Display formatting for dates (deterministic for a given key; en-GB style).
import { fromKey, isoWeek } from './dates.js';

const fmt = (opts) => new Intl.DateTimeFormat('en-GB', opts);
const longF = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortF = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const dayNameF = fmt({ weekday: 'short' });
const monthF = fmt({ month: 'long', year: 'numeric' });
const dmF = fmt({ day: 'numeric', month: 'short' });

export const formatLong = (key) => longF.format(fromKey(key));
export const formatShort = (key) => shortF.format(fromKey(key));
export const formatDayName = (key) => dayNameF.format(fromKey(key));
export const formatMonth = (key) => monthF.format(fromKey(key));
export const formatDM = (key) => dmF.format(fromKey(key));

export const formatRange = (range) => {
  if (range.kind === 'day') return formatLong(range.start);
  if (range.kind === 'month') return formatMonth(range.start);
  return `Week ${isoWeek(range.start).week}, ${formatDM(range.start)} – ${formatDM(range.end)}`;
};

export const formatTime = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
};

export const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
