// Proposed week as an hour grid (T6): modes Move (drag, ± length), Add / remove (click a cell, ✕), Free time (click cells).
// Blocks, busy events and cells share one CSS grid: hour rows × day columns, so an overlap is visible as a red block.
import { esc } from '../lib/html.js';
import { horizonDates, windowMinutesFor } from '../lib/availability.js';
import { formatShort } from '../lib/format.js';
import { timeLabel } from '../lib/dates.js';
import { formatRangeMin, formatDuration } from '../lib/time.js';
import { blockStartMin, blockDurationMin, blockSame } from '../lib/schedule-blocks.js';

const hoursRange = (ctx) => {
  const from = ctx?.displayHours?.from ?? 6;
  const to = ctx?.displayHours?.to ?? 24;
  return { from, to, hours: Array.from({ length: to - from }, (_, i) => from + i) };
};
const MODES = [['move', 'Move'], ['add', 'Add / remove'], ['free', 'Free time']];
const rowOfMin = (min, from) => Math.floor((min - from * 60) / 15) + 2;
const placeHour = (col, h, from) => `grid-column:${col + 2};grid-row:${rowOfMin(h * 60, from)} / span 4`;
const placeBlock = (col, b, from, to) => {
  const s = Math.max(blockStartMin(b), from * 60);
  const e = Math.min(blockStartMin(b) + blockDurationMin(b), to * 60);
  const span = Math.max(1, Math.ceil((e - s) / 15));
  return `grid-column:${col + 2};grid-row:${rowOfMin(s, from)} / span ${span}`;
};

const same = (a, b) => a && blockSame(a, b);
const blockTime = (b) => {
  const [s, d] = [blockStartMin(b), blockDurationMin(b)];
  return s % 60 === 0 && d % 60 === 0 ? timeLabel(s / 60, d / 60) : formatRangeMin(s, d);
};
const isFree = (input, date, h) => windowMinutesFor(input, date).some(([a, b]) => h * 60 < b && (h + 1) * 60 > a);
const isPast = (ctx, date, h) => date === ctx.today && h <= ctx.nowHour;

const cellAction = (mode) => (mode === 'add' ? ' data-action="wp-add"' : mode === 'free' ? ' data-action="wp-free"' : '');
// Past hours today take no drop and no click (T6 grade S3). In Add / Free modes one cell is in the tab order; arrows reach the rest (S5).
const cellAttrs = (mode, past, first) => (past ? '' : ` data-drop="wp"${mode === 'move' ? '' : ` tabindex="${first ? 0 : -1}"`}${cellAction(mode)}`);
const firstOpen = (ctx, dates, from, to) => (ctx.nowHour + 1 <= to - 1 ? [ctx.today, Math.max(from, ctx.nowHour + 1)] : [dates[1], from]);
const QUARTERS = [0, 15, 30, 45];
const isFreeMin = (input, date, m, dur) => windowMinutesFor(input, date).some(([a, b]) => m < b && m + dur > a);
const quarterCell = (a, ctx, range, date, col, h, q) => {
  const past = isPast(ctx, date, h);
  const m = h * 60 + q;
  const cls = `wpc${q ? ' wpc-sub' : ''}${isFreeMin(a.input, date, m, 15) ? ' free' : ''}${past ? ' past' : ''}`;
  const slotAttr = q === 0 ? ` data-slot="${h}"` : '';
  return `<div class="${cls}" style="grid-column:${col + 2};grid-row:${rowOfMin(m, range.from)}" data-date="${date}"${slotAttr} data-min="${m}"${cellAttrs(a.mode, past, false)} data-hour="${h}" title="${esc(formatShort(date))} ${formatRangeMin(m, 15)}"></div>`;
};
const cell = (a, ctx, open, range) => (date, col, h) => {
  if (a.mode === 'move') return QUARTERS.map((q) => quarterCell(a, ctx, range, date, col, h, q)).join('');
  const past = isPast(ctx, date, h);
  const cls = `wpc${isFree(a.input, date, h) ? ' free' : ''}${past ? ' past' : ''}`;
  return `<div class="${cls}" style="${placeHour(col, h, range.from)}" data-date="${date}" data-slot="${h}" data-min="${h * 60}"${cellAttrs(a.mode, past, open[0] === date && open[1] === h)} data-hour="${h}"
    title="${esc(formatShort(date))} ${h}:00"></div>`;
};

const titleOf = (a, id) => a.input.pursuits.find((p) => p.id === id)?.title ?? id;
const numberOf = (a, id) => { const i = a.input.pursuits.findIndex((p) => p.id === id); return i < 0 ? '?' : String(i + 1); };
// Controls sit in the block's top-right corner, inside its box, so a 1 h block always shows them (T6 grade B1).
const controls = (mode, i) => (mode === 'move'
  ? `<span class="wpb-ctl" data-nodrag><button type="button" data-action="wp-shorter" data-i="${i}" aria-label="Shorter" tabindex="-1">−</button><button type="button" data-action="wp-longer" data-i="${i}" aria-label="Longer" tabindex="-1">+</button></span>`
  : mode === 'add' ? `<span class="wpb-ctl"><button type="button" data-action="wp-remove" data-i="${i}" aria-label="Remove this block" tabindex="-1">✕</button></span>` : '');
const KEYS = { move: ': arrows move it, minus and plus change the length, Delete removes it', add: ': Delete removes it', free: '' };
const label = (a, b) => `${blockTime(b)} ${titleOf(a, b.pursuitId)}${b.pinned ? ' (pinned by you)' : ''}`;

const block = (a, dates, bad, { from, to }) => (b, i) => {
  const col = dates.indexOf(b.date);
  if (col < 0) return '';
  const short15 = blockDurationMin(b) <= 15;
  const cls = `wp-block${short15 ? ' wp-15' : ''}${b.pinned ? ' pinned' : ''}${bad(b) ? ' bad' : ''}`;
  const focus = a.mode === 'free' ? '' : ` tabindex="0" aria-label="${esc(label(a, b) + KEYS[a.mode])}"`;
  return `<div class="${cls}" style="${placeBlock(col, b, from, to)}" data-i="${i}" data-pursuit="${esc(b.pursuitId)}" data-date="${b.date}" data-slot="${b.slot}" data-hours="${b.hours}"
    title="${esc(label(a, b))}"${focus} ${a.mode === 'move' ? `data-item="wp:${i}"` : ''}>${controls(a.mode, i)}<span class="wpb-txt"><b class="wp-n">${numberOf(a, b.pursuitId)}</b> ${b.pinned ? '📌 ' : ''}${esc(blockTime(b))} ${esc(titleOf(a, b.pursuitId))}</span></div>`;
};

// Full titles under the grid, numbered like the blocks: readable on a phone without a tooltip (T6 grade N5).
const placed = (a, id) => a.result.proposal.blocks.filter((b) => b.pursuitId === id).reduce((t, b) => t + blockDurationMin(b), 0);
const fmtPlaced = (m) => (m % 60 === 0 ? `${m / 60}h` : formatDuration(m));
const legend = (a) => `<ol class="wp-legend">${a.input.pursuits.map((p, i) =>
  `<li data-pursuit="${esc(p.id)}"><b class="wp-n">${i + 1}</b> ${esc(p.title)} <small class="muted">${fmtPlaced(placed(a, p.id))}</small></li>`).join('')}</ol>`;

const busy = (dates, { from, to }) => (e) => {
  const col = dates.indexOf(e.date);
  return col < 0 ? '' : `<div class="wp-busy" style="${placeBlock(col, e, from, to)}" data-date="${e.date}" data-slot="${e.slot}" data-hours="${e.hours}">${esc(e.title ?? 'busy')}</div>`;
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
  const range = hoursRange(ctx);
  const hits = a.result.violations.filter((v) => v.block);
  const bad = (b) => hits.some((v) => same(v.block, b));
  const heads = dates.map((d, i) => `<b class="wp-head" style="grid-column:${i + 2};grid-row:1">${esc(formatShort(d))}</b>`).join('');
  const labels = range.hours.map((h) => `<small class="wp-hour" style="grid-column:1;grid-row:${rowOfMin(h * 60, range.from)} / span 4">${h}</small>`).join('');
  return `${modeBar(a)}${freeBar(a)}<div class="week-proposal wp-grid mode-${esc(a.mode)}">${heads}${labels}
    ${dates.flatMap((d, col) => range.hours.map((h) => cell(a, ctx, firstOpen(ctx, dates, range.from, range.to), range)(d, col, h))).join('')}
    ${(a.input.busy ?? []).map(busy(dates, range)).join('')}${a.result.proposal.blocks.map(block(a, dates, bad, range)).join('')}</div>${legend(a)}`;
};
