// Edit and defer dialogs (static markup in index.html, filled here).
import { CATEGORIES, DEFER_REASONS, MAX_HOURS, deferTargets, itemHours } from '../lib/model.js';
import { hourLabel } from '../lib/dates.js';
import { formatShort } from '../lib/format.js';
import { esc } from '../lib/html.js';

const $ = (sel) => document.querySelector(sel);

const fillSelects = () => {
  $('#ed-slot').innerHTML = `<option value="">Any time</option>${Array.from({ length: 24 }, (_, h) => `<option value="${h}">${hourLabel(h)}</option>`).join('')}`;
  $('#ed-hours').innerHTML = Array.from({ length: MAX_HOURS }, (_, i) => `<option value="${i + 1}">${i + 1} hour${i ? 's' : ''}</option>`).join('');
  $('#ed-cat').innerHTML = CATEGORIES.map((c) => `<option value="${c.id}">${c.label}</option>`).join('');
  $('#df-chips').innerHTML = DEFER_REASONS.map((r) => `<button type="button" class="chip-btn" data-reason="${esc(r)}">${esc(r)}</button>`).join('');
};

const historyHtml = (item) => ((item.defers ?? []).length
  ? `<h3>Deferral history</h3><ul>${item.defers.map((d) => `<li><span>${d.fromDate ? esc(formatShort(d.fromDate)) : 'Inbox'} → ${d.toDate ? esc(formatShort(d.toDate)) : 'Inbox'}</span> <em>${esc(d.reason)}</em></li>`).join('')}</ul>`
  : '');

// Length only applies to a timed task, and can't run past midnight.
const syncHours = () => {
  const slot = $('#ed-slot').value;
  const max = slot === '' ? MAX_HOURS : 24 - Number(slot);
  $('#ed-hours').disabled = slot === '';
  [...$('#ed-hours').options].forEach((o) => { o.disabled = Number(o.value) > max; });
  if (Number($('#ed-hours').value) > max) $('#ed-hours').value = String(max);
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
  fillSelects();

  const openEdit = (id) => {
    const it = item(id);
    if (!it) return;
    editingId = id;
    $('#ed-title').value = it.title;
    $('#ed-date').value = it.date ?? '';
    $('#ed-slot').value = Number.isInteger(it.slot) ? String(it.slot) : '';
    $('#ed-hours').value = String(itemHours(it));
    syncHours();
    $('#ed-cat').value = it.category;
    $('#ed-notes').value = it.notes ?? '';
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

  $('#edit-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = $('#ed-title').value.trim();
    if (!title) return;
    const slot = $('#ed-slot').value;
    actions.saveItem(editingId, {
      title, date: $('#ed-date').value || null, slot: slot === '' ? null : Number(slot), hours: Number($('#ed-hours').value),
      category: $('#ed-cat').value, notes: $('#ed-notes').value,
    });
    $('#edit-dialog').close();
  });
  $('#ed-slot').addEventListener('change', syncHours);
  $('#ed-cancel').addEventListener('click', () => $('#edit-dialog').close());
  $('#ed-delete').addEventListener('click', (e) => {
    if (!armButton(e.currentTarget, 'Confirm delete')) return;
    actions.deleteItem(editingId);
    $('#edit-dialog').close();
  });
  $('#ed-defer').addEventListener('click', () => { $('#edit-dialog').close(); openDefer(editingId); });

  $('#df-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-reason]');
    if (!chip) return;
    $('#df-reason').value = chip.dataset.reason;
    $('#df-error').hidden = true;
  });
  $('#df-date').addEventListener('input', () => { $('#df-pick').checked = true; });
  $('#defer-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const reason = $('#df-reason').value.trim();
    if (!reason) { $('#df-error').hidden = false; $('#df-reason').focus(); return; }
    const choice = new FormData(e.currentTarget).get('dest');
    const toDate = choice === 'inbox' ? null : choice === 'pick' ? $('#df-date').value || null : choice;
    actions.defer(deferringId, { reason, toDate, toSlot: item(deferringId)?.slot ?? null });
    $('#defer-dialog').close();
  });
  $('#df-cancel').addEventListener('click', () => $('#defer-dialog').close());

  return { openEdit, openDefer };
};
