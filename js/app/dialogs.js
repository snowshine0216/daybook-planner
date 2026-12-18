// Edit and defer dialogs (static markup in index.html, filled here).
import { CATEGORIES, DEFER_REASONS, deferTargets } from '../lib/model.js';
import { hasCompletion } from '../lib/completion.js';
import { DAY_MINUTES, MAX_DURATION, parseClock, formatMin, formatDuration, clampDurationMin, itemStartMin, itemDurationMin } from '../lib/time.js';
import { formatShort } from '../lib/format.js';
import { esc } from '../lib/html.js';

const $ = (sel) => document.querySelector(sel);
const DUR_CHIPS = [15, 20, 30, 45, 60, 90, 120];
const DUR_OPTIONS = [5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 105, 120, 150, 180, 240, 300, 360];

const fillSelects = () => {
  $('#ed-time-list').innerHTML = Array.from({ length: 288 }, (_, i) => `<option value="${formatMin(i * 5)}">`).join('');
  $('#ed-dur-list').innerHTML = DUR_OPTIONS.map((m) => `<option value="${m}">${formatDuration(m)}</option>`).join('');
  $('#ed-dur-chips').innerHTML = DUR_CHIPS.map((m) => `<button type="button" class="chip-btn" data-dur="${m}">${formatDuration(m)}</button>`).join('');
  $('#ed-cat').innerHTML = CATEGORIES.map((c) => `<option value="${c.id}">${c.label}</option>`).join('');
  $('#df-chips').innerHTML = DEFER_REASONS.map((r) => `<button type="button" class="chip-btn" data-reason="${esc(r)}">${esc(r)}</button>`).join('');
};

const historyHtml = (item) => ((item.defers ?? []).length
  ? `<h3>Deferral history</h3><ul>${item.defers.map((d) => `<li><span>${d.fromDate ? esc(formatShort(d.fromDate)) : 'Inbox'} → ${d.toDate ? esc(formatShort(d.toDate)) : 'Inbox'}</span> <em>${esc(d.reason)}</em></li>`).join('')}</ul>`
  : '');

const syncDuration = () => {
  const startMin = parseClock($('#ed-slot').value);
  const max = startMin === null ? MAX_DURATION : Math.min(MAX_DURATION, Math.max(1, DAY_MINUTES - startMin));
  $('#ed-dur').disabled = startMin === null;
  $('#ed-dur').max = String(max);
  if (startMin !== null && Number($('#ed-dur').value) > max) $('#ed-dur').value = String(max);
  $('#ed-dur-chips').querySelectorAll('button').forEach((b) => { b.disabled = startMin === null || Number(b.dataset.dur) > max; });
};

const syncRepeat = () => {
  const mode = $('#ed-repeat').value;
  $('#ed-repeat-days').hidden = mode !== 'days';
  $('#ed-repeat-end-wrap').hidden = mode === 'none';
};

const fillRepeat = (series) => {
  const rule = series?.rule;
  $('#ed-repeat').value = rule?.cadence ?? 'none';
  $('#ed-repeat-end').value = rule?.endDate ?? '';
  const days = new Set(rule?.days ?? []);
  $('#ed-repeat-days').querySelectorAll('input').forEach((c) => { c.checked = days.has(Number(c.value)); });
  $('#ed-scope-wrap').hidden = !series;
  $('#ed-scope-one').checked = true;
  syncRepeat();
};

const readRepeat = () => {
  const cadence = $('#ed-repeat').value;
  if (cadence === 'none') return { cadence: 'none' };
  const days = cadence === 'days' ? [...$('#ed-repeat-days').querySelectorAll('input:checked')].map((c) => Number(c.value)) : undefined;
  return { cadence, ...(days ? { days } : {}), endDate: $('#ed-repeat-end').value || null };
};
const editScope = () => ($('#ed-scope-wrap').hidden || $('#ed-scope-one').checked ? 'one' : 'future');

const fillCompletion = (it, draft) => {
  const showComp = it.status === 'done' || hasCompletion(it) || Boolean(draft?.accomplished || draft?.unfinished);
  $('#ed-comp-wrap').hidden = !showComp;
  $('#ed-comp-acc').value = draft?.accomplished ?? it.completion?.accomplished ?? '';
  $('#ed-comp-unf').value = draft?.unfinished ?? it.completion?.unfinished ?? '';
};

const readCompletion = () => {
  if ($('#ed-comp-wrap').hidden) return undefined;
  const acc = $('#ed-comp-acc').value.trim();
  const unf = $('#ed-comp-unf').value.trim();
  return acc || unf ? { accomplished: acc, unfinished: unf, updatedAt: new Date().toISOString() } : null;
};

const armButton = (btn, label) => {
  if (btn.dataset.armed === '1') return true;
  btn.dataset.armed = '1';
  btn.textContent = label;
  return false;
};
const disarm = (btn, text) => { btn.dataset.armed = ''; btn.textContent = text; };

export const createDialogs = ({ getState, actions }) => {
  let editingId = null;
  let deferringId = null;
  const item = (id) => getState().items.find((i) => i.id === id);
  const seriesOf = (it) => (it.seriesId ? (getState().recurrences ?? []).find((r) => r.id === it.seriesId) : null);
  fillSelects();

  const openEdit = (id) => {
    const it = item(id);
    if (!it) return;
    editingId = id;
    const startMin = itemStartMin(it);
    $('#ed-title').value = it.title;
    $('#ed-date').value = it.date ?? '';
    $('#ed-slot').value = startMin === null ? '' : formatMin(startMin);
    $('#ed-dur').value = String(itemDurationMin(it));
    syncDuration();
    $('#ed-cat').value = it.category;
    $('#ed-notes').value = it.notes ?? '';
    fillCompletion(it, getState().drafts?.[`comp:${id}`]?.dirty);
    fillRepeat(seriesOf(it));
    $('#ed-history').innerHTML = historyHtml(it);
    $('#ed-defer').hidden = it.status === 'done';
    disarm($('#ed-delete'), 'Delete');
    $('#edit-dialog').showModal();
  };

  const openDefer = (id) => {
    const it = item(id);
    if (!it) return;
    deferringId = id;
    const { nextDay, nextWeek } = deferTargets(it, getState().today);
    $('#df-title').textContent = it.title;
    $('#df-reason').value = '';
    $('#df-error').hidden = true;
    $('#df-next-day').value = nextDay;
    $('#df-next-day-l').textContent = formatShort(nextDay);
    $('#df-next-week').value = nextWeek;
    $('#df-next-week-l').textContent = formatShort(nextWeek);
    $('#df-next-day').checked = true;
    $('#df-date').value = nextDay;
    $('#df-date').min = getState().today;
    $('#defer-dialog').showModal();
  };

  const submitEdit = (e) => {
    e.preventDefault();
    const title = $('#ed-title').value.trim();
    if (!title) return;
    const date = $('#ed-date').value || null;
    const startMin = date ? parseClock($('#ed-slot').value) : null;
    const durationMin = clampDurationMin(Number($('#ed-dur').value), startMin);
    const comp = readCompletion();
    const patch = { title, date, startMin, durationMin, category: $('#ed-cat').value, notes: $('#ed-notes').value, ...(comp !== undefined ? { completion: comp } : {}) };
    actions.saveTaskWithRepeat(editingId, patch, readRepeat(), editScope());
    actions.clearCompletionDraft?.(editingId);
    $('#edit-dialog').close();
  };

  $('#ed-comp-clear').addEventListener('click', () => { $('#ed-comp-acc').value = ''; $('#ed-comp-unf').value = ''; });

  $('#edit-form').addEventListener('submit', submitEdit);
  $('#ed-slot').addEventListener('input', syncDuration);
  $('#ed-repeat').addEventListener('change', syncRepeat);
  $('#ed-slot-clear').addEventListener('click', () => { $('#ed-slot').value = ''; syncDuration(); });
  $('#ed-dur-chips').addEventListener('click', (e) => { const c = e.target.closest('[data-dur]'); if (c && !c.disabled) $('#ed-dur').value = c.dataset.dur; });
  $('#ed-cancel').addEventListener('click', () => $('#edit-dialog').close());
  $('#ed-duplicate').addEventListener('click', () => { actions.duplicateItem(editingId); $('#edit-dialog').close(); });
  $('#ed-delete').addEventListener('click', (e) => {
    if (!armButton(e.currentTarget, 'Confirm delete')) return;
    actions.deleteTaskWithScope(editingId, editScope());
    $('#edit-dialog').close();
  });
  $('#ed-defer').addEventListener('click', () => { $('#edit-dialog').close(); openDefer(editingId); });

  $('#df-chips').addEventListener('click', (e) => { const c = e.target.closest('[data-reason]'); if (c) { $('#df-reason').value = c.dataset.reason; $('#df-error').hidden = true; } });
  $('#df-date').addEventListener('input', () => { $('#df-pick').checked = true; });
  $('#defer-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const reason = $('#df-reason').value.trim();
    if (!reason) { $('#df-error').hidden = false; $('#df-reason').focus(); return; }
    const choice = new FormData(e.currentTarget).get('dest');
    const toDate = choice === 'inbox' ? null : choice === 'pick' ? $('#df-date').value || null : choice;
    const cur = item(deferringId);
    actions.defer(deferringId, { reason, toDate, toSlot: cur?.slot ?? null, toStartMin: itemStartMin(cur) });
    $('#defer-dialog').close();
  });
  $('#df-cancel').addEventListener('click', () => $('#defer-dialog').close());

  return { openEdit, openDefer };
};
