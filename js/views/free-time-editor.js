// Reusable Free Time & schedule display editor (used in both Settings and Plan before Arrange).
import { esc } from '../lib/html.js';
import { startOfWeek, addDays, hourLabel } from '../lib/dates.js';
import { availabilityOf, formatWindows, capOf, summarizeFreeTime } from '../lib/free-time.js';
import { DEFAULT_TEMPLATE } from '../lib/plan-flow.js';
import { DAY_HOURS } from '../lib/model.js';

const ORDER = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const hourOpts = (from, to, cur) => Array.from({ length: to - from + 1 }, (_, i) => {
  const h = from + i;
  return `<option value="${h}"${h === cur ? ' selected' : ''}>${hourLabel(h)}</option>`;
}).join('');

const dayRow = (prefix, d, label, windows, disabled) => `<div class="ft-day"><label for="${esc(prefix)}-ft-d-${d}"><strong>${label}</strong></label>
  <input id="${esc(prefix)}-ft-d-${d}" name="day.${d}" value="${esc(formatWindows(windows))}" placeholder="09:00-12:00, 19:00-22:00"${disabled}></div>`;

const rangeMeta = (r) => {
  const span = `${r.from}–${r.to}`;
  const dates = r.label?.replace(/\s+/g, '') === span ? '' : `${r.from} – ${r.to} · `;
  return `${dates}Mon–Fri ${formatWindows(r.byDay?.[1])} · Sat–Sun ${formatWindows(r.byDay?.[6])}`;
};

const rangeRow = (r, editingId, disabled) => {
  const active = r.id === editingId;
  return `<li class="ft-range-item${active ? ' is-editing' : ''}">
    <button type="button" class="ft-range-open" data-action="ft-range-edit" data-id="${esc(r.id)}"${disabled}>
      <strong>${esc(r.label)}</strong>
      <small class="muted">${esc(rangeMeta(r))}</small>
    </button>
    <span class="ft-range-acts">
      <button type="button" class="chip-btn" data-action="ft-range-edit" data-id="${esc(r.id)}"${disabled}>${active ? 'Editing' : 'Edit'}</button>
      <button type="button" class="chip-btn" data-action="ft-range-del" data-id="${esc(r.id)}"${disabled}>Remove</button>
    </span>
  </li>`;
};

const scopeRow = (prefix, mon, sun, editing, disabled) => {
  const hide = editing ? '' : ' hidden';
  return `<div class="ft-scope row">
  <label for="${esc(prefix)}-ft-scope"><strong>Apply to</strong></label>
  <select id="${esc(prefix)}-ft-scope" name="scope" data-ft-scope${disabled}>
    <option value="default"${editing ? '' : ' selected'}>Default weekly schedule (all weeks)</option>
    <option value="week">This week (${esc(mon)} – ${esc(sun)})</option>
    <option value="range"${editing ? ' selected' : ''}>Custom date range</option>
  </select>
  <input type="date" name="from" value="${esc(editing ? editing.from : mon)}" aria-label="From date" data-ft-range${hide}${disabled}>
  <input type="date" name="to" value="${esc(editing ? editing.to : sun)}" aria-label="To date" data-ft-range${hide}${disabled}>
  <input type="text" name="label" value="${esc(editing ? editing.label : '')}" placeholder="Label (e.g. Holiday)" maxlength="60" aria-label="Range label" data-ft-range${hide}${disabled}>
</div>`;
};

const toolsRow = (prefix, cap, dh, editing, disabled) => `<div class="row ft-tools">
  <button type="button" class="chip-btn" data-action="ft-copy-weekdays"${disabled}>Copy Mon → Tue–Fri</button>
  <button type="button" class="chip-btn" data-action="ft-copy-weekend"${disabled}>Copy Sat → Sun</button>
  <label class="muted" for="${esc(prefix)}-ft-cap">Max hours/day</label>
  <input id="${esc(prefix)}-ft-cap" name="cap" type="number" min="1" max="12" step="1" value="${cap}" class="num"${disabled}>
  <label class="muted" for="${esc(prefix)}-ft-start">Visible hours</label>
  <select id="${esc(prefix)}-ft-start" name="dayStartHour" aria-label="Timeline start hour"${disabled}>${hourOpts(0, 23, dh.from)}</select>
  <span>–</span>
  <select id="${esc(prefix)}-ft-end" name="dayEndHour" aria-label="Timeline end hour"${disabled}>${hourOpts(1, 24, dh.to)}</select>
  <button type="submit" class="btn primary"${disabled}>${editing ? 'Update date range' : 'Save free time'}</button>
  ${editing ? `<button type="button" class="btn" data-action="ft-range-cancel"${disabled}>Cancel</button>` : ''}
</div>`;

const editingBar = (editing, disabled) => (editing ? `<div class="row ft-editing-bar" role="status">
  <span>Editing <strong>${esc(editing.label)}</strong> (${esc(editing.from)} – ${esc(editing.to)})</span>
  <button type="button" class="chip-btn" data-action="ft-range-cancel"${disabled}>Back to default</button>
</div>` : '');

const summaryBar = (free, today, editingId, disabled) => {
  const active = today ? (free.ranges ?? []).find((r) => r.from <= today && today <= r.to) : null;
  const editBtn = active && active.id !== editingId
    ? `<button type="button" class="chip-btn" data-action="ft-range-edit" data-id="${esc(active.id)}"${disabled}>Edit active</button>` : '';
  return `<div class="row ft-summary">
    <span class="muted"><strong>Active schedule:</strong> ${esc(summarizeFreeTime(free, today))}</span>${editBtn}
  </div>`;
};

const rangesBox = (ranges, editingId, disabled) => (ranges.length
  ? `<div class="ft-ranges"><h3>Saved date ranges</h3><p class="hint">Click a saved schedule to view or edit its hours.</p>
    <ul>${ranges.map((r) => rangeRow(r, editingId, disabled)).join('')}</ul></div>` : '');

export const freeTimeEditor = ({ availability = [], planCap, displayHours = DAY_HOURS, today = '', disabled = '', prefix = 'set', editingFreeRange = null, showSummary = false }) => {
  const free = availabilityOf(availability, DEFAULT_TEMPLATE);
  const ranges = free.ranges ?? [];
  const editing = ranges.find((r) => r.id === editingFreeRange) ?? null;
  const byDay = editing ? editing.byDay : free.byDay;
  const cap = planCap ?? capOf(availability) ?? DEFAULT_TEMPLATE.dailyCapHours;
  const mon = today ? startOfWeek(today) : '';
  const sun = mon ? addDays(mon, 6) : '';
  return `<form class="ft-form" data-form="free-time-save" data-prefix="${esc(prefix)}">
  ${showSummary ? summaryBar(free, today, editing?.id ?? null, disabled) : ''}
  ${editingBar(editing, disabled)}
  ${editing ? `<input type="hidden" name="rangeId" value="${esc(editing.id)}">` : ''}
  ${scopeRow(prefix, mon, sun, editing, disabled)}
  <div class="ft-days">${ORDER.map(([d, label]) => dayRow(prefix, d, label, byDay?.[d], disabled)).join('')}</div>
  ${toolsRow(prefix, cap, displayHours ?? DAY_HOURS, editing, disabled)}
  <p class="hint">Enter time spans as HH:MM–HH:MM separated by commas (e.g. 09:00–12:00, 19:30–22:00), or None for no free time.</p>
  ${rangesBox(ranges, editing?.id ?? null, disabled)}
</form>`;
};
