// Proposed week as an hour grid (T6): modes Move (drag, ± length), Add / remove (click a cell, ✕), Free time (click cells).
// Blocks, busy events and cells share one CSS grid: hour rows × day columns, so an overlap is visible as a red block.
import { esc } from '../lib/html.js';
import { horizonDates, windowsFor } from '../lib/availability.js';
import { formatShort } from '../lib/format.js';
import { timeLabel } from '../lib/dates.js';

const FROM = 6;
const TO = 24;
const HOURS = Array.from({ length: TO - FROM }, (_, i) => FROM + i);
const MODES = [['move', 'Move'], ['add', 'Add / remove'], ['free', 'Free time']];
const row = (h) => h - FROM + 2;
const place = (col, slot, hours) => `grid-column:${col + 2};grid-row:${row(Math.max(slot, FROM))} / span ${Math.max(1, Math.min(hours, TO - slot))}`;

const same = (a, b) => a && a.pursuitId === b.pursuitId && a.date === b.date && a.slot === b.slot && a.hours === b.hours;
const isFree = (input, date, h) => windowsFor(input, date).some(([a, b]) => h >= a && h < b);
const isPast = (ctx, date, h) => date === ctx.today && h <= ctx.nowHour;

const cellAction = (mode, past) => (past ? '' : mode === 'add' ? ' data-action="wp-add"' : mode === 'free' ? ' data-action="wp-free"' : '');
const cell = (a, ctx, date, col, h) => {
  const past = isPast(ctx, date, h);
  const cls = `wpc${isFree(a.input, date, h) ? ' free' : ''}${past ? ' past' : ''}`;
  return `<div class="${cls}" style="${place(col, h, 1)}" data-drop="wp" data-date="${date}" data-slot="${h}"${cellAction(a.mode, past)} data-hour="${h}"
    title="${esc(formatShort(date))} ${h}:00"></div>`;
};

const titleOf = (a, id) => a.input.pursuits.find((p) => p.id === id)?.title ?? id;
const controls = (mode, i) => (mode === 'move'
  ? `<span class="wpb-ctl" data-nodrag><button type="button" data-action="wp-shorter" data-i="${i}" aria-label="Shorter">−</button><button type="button" data-action="wp-longer" data-i="${i}" aria-label="Longer">+</button></span>`
  : mode === 'add' ? `<span class="wpb-ctl"><button type="button" data-action="wp-remove" data-i="${i}" aria-label="Remove this block">✕</button></span>` : '');

const block = (a, dates, bad) => (b, i) => {
  const col = dates.indexOf(b.date);
  if (col < 0) return '';
  const cls = `wp-block${b.pinned ? ' pinned' : ''}${bad(b) ? ' bad' : ''}`;
  return `<div class="${cls}" style="${place(col, b.slot, b.hours)}" data-i="${i}" data-pursuit="${esc(b.pursuitId)}" data-date="${b.date}" data-slot="${b.slot}" data-hours="${b.hours}"
    title="${esc(`${timeLabel(b.slot, b.hours)} ${titleOf(a, b.pursuitId)}${b.pinned ? ' (pinned by you)' : ''}`)}" ${a.mode === 'move' ? `data-item="wp:${i}"` : ''}>${b.pinned ? '📌 ' : ''}${esc(timeLabel(b.slot, b.hours))} ${esc(titleOf(a, b.pursuitId))}${controls(a.mode, i)}</div>`;
};

const busy = (dates) => (e) => {
  const col = dates.indexOf(e.date);
  return col < 0 ? '' : `<div class="wp-busy" style="${place(col, e.slot, e.hours)}" data-date="${e.date}" data-slot="${e.slot}" data-hours="${e.hours}">${esc(e.title ?? 'busy')}</div>`;
};

const modeBar = (a) => `<div class="row wp-modes" role="group" aria-label="Edit mode">${MODES.map(([m, label]) =>
  `<button type="button" class="btn${a.mode === m ? ' accent' : ''}" data-action="wp-mode" data-mode="${m}" aria-pressed="${a.mode === m}">${label}</button>`).join('')}
  ${a.mode === 'add' ? `<select id="wp-pursuit" data-keep aria-label="Pursuit to add">${a.input.pursuits.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join('')}</select>` : ''}
  <button type="button" class="btn" data-action="wp-undo"${a.history?.length ? '' : ' disabled'}>Undo edit</button></div>`;

const freeBar = (a) => (Object.keys(a.free?.edits ?? {}).length ? `<div class="row" id="wp-free-save"><span class="muted">Free time changed for this week.</span>
  <button type="button" class="btn" data-action="wp-free-save" data-kind="week">Keep for this week only</button>
  <button type="button" class="btn" data-action="wp-free-save" data-kind="template">Save as my weekly template</button></div>` : '');

export const weekGrid = (a, ctx) => {
  const dates = horizonDates(a.input);
  const hits = a.result.violations.filter((v) => v.block);
  const bad = (b) => hits.some((v) => same(v.block, b));
  const heads = dates.map((d, i) => `<b class="wp-head" style="grid-column:${i + 2};grid-row:1">${esc(formatShort(d))}</b>`).join('');
  const labels = HOURS.map((h) => `<small class="wp-hour" style="grid-column:1;grid-row:${row(h)}">${h}</small>`).join('');
  return `${modeBar(a)}${freeBar(a)}<div class="week-proposal wp-grid mode-${esc(a.mode)}">${heads}${labels}
    ${dates.flatMap((d, col) => HOURS.map((h) => cell(a, ctx, d, col, h))).join('')}
    ${(a.input.busy ?? []).map(busy(dates)).join('')}${a.result.proposal.blocks.map(block(a, dates, bad)).join('')}</div>`;
};
