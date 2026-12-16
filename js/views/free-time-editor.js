// Reusable Free Time & schedule display editor (used in both Settings and Plan before Arrange).
import { esc } from '../lib/html.js';
import { startOfWeek, addDays, hourLabel } from '../lib/dates.js';
import { availabilityOf, formatWindows, capOf } from '../lib/free-time.js';
import { DEFAULT_TEMPLATE } from '../lib/plan-flow.js';
import { DAY_HOURS } from '../lib/model.js';

const ORDER = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const hourOpts = (from, to, cur) => Array.from({ length: to - from + 1 }, (_, i) => {
  const h = from + i;
  return `<option value="${h}"${h === cur ? ' selected' : ''}>${hourLabel(h)}</option>`;
}).join('');

const dayRow = (d, label, windows, disabled) => `<div class="ft-day"><label for="ft-d-${d}"><strong>${label}</strong></label>
  <input id="ft-d-${d}" name="day.${d}" value="${esc(formatWindows(windows))}" placeholder="09:00-12:00, 19:00-22:00"${disabled}></div>`;

const rangeRow = (r, disabled) => `<li class="ft-range-item"><span><strong>${esc(r.label)}</strong> <small class="muted">${esc(r.from)} – ${esc(r.to)} · Mon–Fri ${esc(formatWindows(r.byDay?.[1]))}</small></span>
  <button type="button" class="chip-btn" data-action="ft-range-del" data-id="${esc(r.id)}"${disabled}>Remove</button></li>`;

const scopeRow = (prefix, mon, sun, disabled) => `<div class="ft-scope row">
  <label for="${prefix}-ft-scope"><strong>Apply to</strong></label>
  <select id="${prefix}-ft-scope" name="scope" data-ft-scope${disabled}>
    <option value="default">Default weekly schedule (all weeks)</option>
    <option value="week">This week (${esc(mon)} – ${esc(sun)})</option>
    <option value="range">Custom date range</option>
  </select>
  <input type="date" name="from" value="${esc(mon)}" aria-label="From date" data-ft-range hidden${disabled}>
  <input type="date" name="to" value="${esc(sun)}" aria-label="To date" data-ft-range hidden${disabled}>
  <input type="text" name="label" placeholder="Label (e.g. Holiday)" maxlength="60" aria-label="Range label" data-ft-range hidden${disabled}>
</div>`;

const toolsRow = (prefix, cap, dh, disabled) => `<div class="row ft-tools">
  <button type="button" class="chip-btn" data-action="ft-copy-weekdays"${disabled}>Copy Mon → Tue–Fri</button>
  <button type="button" class="chip-btn" data-action="ft-copy-weekend"${disabled}>Copy Sat → Sun</button>
  <label class="muted" for="${prefix}-ft-cap">Max hours/day</label>
  <input id="${prefix}-ft-cap" name="cap" type="number" min="1" max="12" step="1" value="${cap}" class="num"${disabled}>
  <label class="muted" for="${prefix}-ft-start">Visible hours</label>
  <select id="${prefix}-ft-start" name="dayStartHour" aria-label="Timeline start hour"${disabled}>${hourOpts(0, 23, dh.from)}</select>
  <span>–</span>
  <select id="${prefix}-ft-end" name="dayEndHour" aria-label="Timeline end hour"${disabled}>${hourOpts(1, 24, dh.to)}</select>
  <button type="submit" class="btn primary"${disabled}>Save free time</button>
</div>`;

const rangesBox = (ranges, disabled) => (ranges.length
  ? `<div class="ft-ranges"><h3>Saved date ranges</h3><ul>${ranges.map((r) => rangeRow(r, disabled)).join('')}</ul></div>` : '');

export const freeTimeEditor = ({ availability = [], planCap, displayHours = DAY_HOURS, today = '', disabled = '', prefix = 'set' }) => {
  const free = availabilityOf(availability, DEFAULT_TEMPLATE);
  const cap = planCap ?? capOf(availability) ?? DEFAULT_TEMPLATE.dailyCapHours;
  const mon = today ? startOfWeek(today) : '';
  const sun = mon ? addDays(mon, 6) : '';
  return `<form class="ft-form" data-form="free-time-save" data-prefix="${esc(prefix)}">
  ${scopeRow(prefix, mon, sun, disabled)}
  <div class="ft-days">${ORDER.map(([d, label]) => dayRow(d, label, free.byDay[d], disabled)).join('')}</div>
  ${toolsRow(prefix, cap, displayHours ?? DAY_HOURS, disabled)}
  <p class="hint">Enter time spans as HH:MM–HH:MM separated by commas (e.g. 09:00–12:00, 19:30–22:00), or None for no free time.</p>
  ${rangesBox(free.ranges ?? [], disabled)}
</form>`;
};
