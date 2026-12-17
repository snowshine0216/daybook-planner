// Settings is a pure view. Preferences are persisted by the app's settings actions.
import { esc } from '../lib/html.js';
import { proactiveOf } from '../lib/briefs.js';
import { MODELS } from './plan-models.js';
import { freeTimeEditor } from './free-time-editor.js';

const record = (s, id) => s.settings.find((r) => r.id === id) ?? {};
const disabled = (s) => s.store?.kind !== 'server' || !s.loaded?.includes('settings') || s.settingsBusy ? ' disabled' : '';
const sectionHead = (number, title, text) => `<header class="settings-heading"><span class="settings-number">${number}</span><div><h2>${title}</h2><p class="muted">${text}</p></div></header>`;
const toggle = (s, key, label, description, checked) => `<label class="setting-toggle" for="setting-${key}"><span><strong>${label}</strong><small>${description}</small></span>
  <input id="setting-${key}" type="checkbox" data-setting="${key}"${checked ? ' checked' : ''}${disabled(s)}></label>`;

const freeTime = (s) => `<section class="panel">${sectionHead('01', 'Free time &amp; schedule display', 'Set when AI can schedule blocks (default weekly, this week, or a custom date span) and the visible timeline hours.')}
  ${freeTimeEditor({ availability: s.availability, planCap: s.planCap, displayHours: s.displayHours, today: s.today, disabled: disabled(s), prefix: 'set', editingFreeRange: s.editingFreeRange, showSummary: true })}</section>`;

const proactive = (s) => {
  const p = proactiveOf(s.settings);
  return `<section class="panel">${sectionHead('02', 'Proactive briefs', 'Choose when Daybook offers a check-in. Changes save immediately.')}
  ${toggle(s, 'morning', 'Morning brief', 'From 06:00, a short view of the day ahead.', p.morning)}
  ${toggle(s, 'evening', 'Evening brief', 'From 21:00, reflect on what happened today.', p.evening)}
  ${toggle(s, 'weekly', 'Sunday check-in', 'From 06:00 on Sunday, review progress and propose next week.', p.weekly)}
  <p class="hint">Switching off future briefs keeps the cards already saved. Proposed blocks always wait for Apply.</p></section>`;
};

const privacy = (s) => `<section class="panel">${sectionHead('03', 'Note sharing', 'You choose what leaves this Mac.')}
  ${toggle(s, 'notesOptIn', 'Share notes with the coach', 'Off by default. When enabled, the selected provider receives up to 300 characters from each of your 40 most recent notes in coach requests.', record(s, 'privacy').notesOptIn === true)}
  <p class="hint">Shared notes also become part of the full local call trace. Switching off stops future sharing. It cannot recall text already sent to a provider or remove past traces.</p></section>`;

const jobSelect = (s, key, label) => {
  const current = record(s, 'models')[key] ?? 'deepseek-flash';
  return `<label class="setting-model" for="setting-${key}"><strong>${label}</strong><select id="setting-${key}" data-setting="${key}"${disabled(s)}>${MODELS
    .map(([id, name]) => `<option value="${id}"${id === current ? ' selected' : ''}>${name}</option>`).join('')}</select></label>`;
};
const models = (s) => `<section class="panel">${sectionHead('04', 'Models by job', 'Saved defaults for each planning flow. You can still choose a model for an individual request.')}
  <div class="settings-models">${[['intake', 'Understand tasks'], ['plan', 'Arrange the week'], ['roadmap', 'Break down a roadmap'], ['coach', 'Planning coach'], ['brief', 'Proactive briefs']]
    .map(([key, label]) => jobSelect(s, key, label)).join('')}</div></section>`;

const bytes = (n) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
const keyRow = (m) => `<li><strong>${esc(m.id)}</strong><span class="setting-key ${m.keyPresent ? 'present' : ''}">${m.keyPresent ? 'Key detected' : 'Key missing'}</span></li>`;
const rateRow = (id, band, p) => `<tr><th scope="row">${esc(id)}<small>${esc(band)}</small></th><td>${esc(p.input)}</td><td>${esc(p.inputCached)}</td><td>${esc(p.output)}</td></tr>`;
const rateRows = (prices) => Object.entries(prices?.models ?? {}).flatMap(([id, m]) => Object.entries(m.bands ?? {}).map(([band, p]) => rateRow(id, band, p))).join('');
const safeLink = (url) => /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noreferrer">Source</a>` : '';
const priceNotes = (prices) => Object.entries(prices?.models ?? {}).map(([id, m]) => `<div class="settings-price-note"><strong>${esc(id)}</strong> · checked ${esc(m.checked ?? '—')}
  ${(m.sources ?? []).map(safeLink).join(' · ')}${(m.notes ?? []).map((n) => `<p>${esc(n)}</p>`).join('')}</div>`).join('');

const systemDetails = (info) => `<ul class="settings-keys">${(info.models ?? []).map(keyRow).join('')}</ul>
  <p class="settings-storage"><strong>${bytes(info.traceBytes ?? 0)}</strong><span>of local traces · kept forever until you delete them</span></p>
  <h3>Configured token prices</h3><p class="hint">${esc(info.prices?.currency ?? '')} · ${esc(info.prices?.unit ?? '')} · table ${esc(info.prices?.version ?? '—')}</p>
  <div class="table-wrap"><table class="ptable settings-prices"><thead><tr><th scope="col">Model / band</th><th scope="col">Input</th><th scope="col">Cached input</th><th scope="col">Output</th></tr></thead><tbody>${rateRows(info.prices)}</tbody></table></div>
  <details><summary>Price sources and assumptions</summary>${priceNotes(info.prices)}</details>`;
const system = (s) => `<section class="panel">${sectionHead('05', 'Connection &amp; usage', 'Key values stay on the server. Every LLM call records its input, answer, time and cost.')}
  <button type="button" class="btn small settings-refresh" data-action="settings-refresh"${s.settingsBusy ? ' disabled' : ''}>Refresh status</button>
  ${!s.settingsInfo ? '<p class="muted" role="status">Loading key status and trace size…</p>' : s.settingsInfo.error ? `<p class="error" role="status">Could not load status. ${esc(s.settingsInfo.error)}</p>` : systemDetails(s.settingsInfo)}</section>`;

const wipeForm = (s, kind, title, description, token) => `<form class="settings-wipe" data-wipe="${kind}" autocomplete="off"><h3>${title}</h3><p class="muted">${description}</p>
  <label for="wipe-${kind}">Type <strong>${token}</strong> to confirm</label><div class="settings-confirm"><input id="wipe-${kind}" name="confirm" required pattern="${token}" aria-label="Confirm ${kind === 'data' ? 'planner' : 'trace'} deletion" spellcheck="false"${disabled(s)}>
  <button class="btn danger" type="submit"${disabled(s)}>Delete ${kind === 'data' ? 'planner data' : 'traces'}</button></div></form>`;
const doors = (s) => `<section class="panel settings-danger">${sectionHead('06', 'Delete local data', 'These actions require a typed confirmation.')}
  ${wipeForm(s, 'data', 'Reset the planner', 'Delete tasks, notes, goals, plans, chats, briefs and settings. A final snapshot is saved under data/trash/ before deletion. Call traces are retained.', 'DELETE')}
  ${wipeForm(s, 'traces', 'Delete call traces', 'Permanently remove the local LLM call history, including recorded prompts and shared notes. Planner data and recovery snapshots remain.', 'DELETE TRACES')}</section>`;

export const settingsView = (s) => `<div class="settings-page" aria-busy="${Boolean(s.settingsBusy)}"><header class="settings-intro"><p class="settings-eyebrow">Your workspace</p><h1>Settings</h1><p class="muted">Manage briefs, model defaults and local data.</p></header>
  ${disabled(s) && !s.settingsBusy ? '<p class="panel muted" role="status">Settings changes require the local Daybook server and your saved preferences to finish loading.</p>' : ''}
  ${s.settingsBusy ? '<p class="panel muted" role="status">Saving changes…</p>' : ''}${freeTime(s)}${proactive(s)}${privacy(s)}${models(s)}${system(s)}${doors(s)}</div>`;
