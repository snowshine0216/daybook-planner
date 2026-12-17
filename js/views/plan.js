// Plan view: goals in (LLM intake → drafts you check and edit), pursuits out, each with progress from linked tasks.
import { esc } from '../lib/html.js';
import { KINDS, pursuitProgress } from '../lib/pursuits.js';
import { formatDuration } from '../lib/time.js';
import { MODELS } from './plan-models.js';
import { planWeekPanel } from './plan-week.js';

const options = (list, current) => list.map(([v, label]) => `<option value="${esc(v)}"${String(v) === String(current) ? ' selected' : ''}>${esc(label)}</option>`).join('');
const kindOptions = (current) => options(KINDS.map((k) => [k, k]), current);
const SCHED_OPTS = [['one_off', 'One-off'], ['daily', 'Daily'], ['weekdays', 'Weekdays'], ['weekly', 'Weekly']];
const SESS_MINS = [[15, '15m'], [30, '30m'], [45, '45m'], [60, '1h'], [90, '1h 30m'], [120, '2h']];
const isHttp = (u) => /^https?:\/\//i.test(u);
const isBare = (u) => /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u);
const link = (u) => {
  const href = isHttp(u) ? u : isBare(u) ? `https://${u}` : null;
  return href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(isHttp(u) ? u.replace(/^https?:\/\//i, '') : u)}</a>` : esc(u);
};
const resourcesOf = (p) => (Array.isArray(p.resources) ? p.resources : []);
const links = (p) => resourcesOf(p).map(link).join('<br>');

const statusLine = (intake) => {
  if (!intake) return '';
  if (intake.status === 'running') return 'Reading your goals…';
  if (intake.status === 'error') return `Could not read your goals: ${esc(intake.error)}`;
  return intake.ms != null ? `${esc(intake.model)} · ${(intake.ms / 1000).toFixed(1)}s` : '';
};

const intakePanel = (intake, model, round) => `<section class="panel plan-intake">
  <h2 class="sec">Your goals</h2>
  <p class="muted">Type or paste what you want to get through: books, courses, videos, daily habits (e.g. "Every day read 30 min"). Links and dates are fine, English or 中文.</p>
  <label class="sr" for="intake-text-${round}">Your goals</label>
  <textarea id="intake-text-${round}" name="goals" data-intake-text data-keep rows="6" placeholder="1. Read DDIA ch.1-3 by next Friday https://dataintensive.net/&#10;2. Every day read 30 min">${esc(intake?.text ?? '')}</textarea>
  <div class="row">
    <button type="button" class="btn primary" data-action="intake-run"${intake?.drafts?.length ? ' data-confirm="Replace the rows below?"' : ''}${intake?.status === 'running' ? ' disabled' : ''}>Understand</button>
    <label class="muted" for="intake-model">Model</label><select id="intake-model" data-keep>${options(MODELS, model)}</select>
    <span class="muted" role="status" id="intake-status">${statusLine(intake)}</span>
  </div>
</section>`;

const field = (d, name, attrs) => `<input id="dr-${esc(d.draftId)}-${name}" name="${esc(d.draftId)}.${name}" data-keep ${attrs}>`;
const dropCell = (d) => `<td><button type="button" class="icon-btn" data-action="draft-drop" data-id="${esc(d.draftId)}" aria-label="Remove row">✕</button></td>`;
const notes = (d, titles, existing) => {
  const after = (d.prerequisites ?? []).filter((p) => titles[p]).map((p) => titles[p]);
  return `${after.length ? `<small class="muted">after ${esc(after.join(', '))}</small>` : ''}${d.assumptions ? `<small class="muted">${esc(d.assumptions)}</small>` : ''}`
    + `${existing.has(d.title.trim().toLowerCase()) ? '<small class="warn">already a pursuit with this title</small>' : ''}`;
};

const schedValue = (d) => (d.scheduleType === 'recurring' ? (d.recurrence?.cadence ?? 'daily') : 'one_off');
const effortCell = (d) => {
  const rec = d.scheduleType === 'recurring';
  const sm = d.recurrence?.sessionMinutes ?? 30;
  const tpw = d.recurrence?.timesPerWeek ?? 3;
  return `<div class="sched-cell"><select id="dr-${esc(d.draftId)}-schedule" name="${esc(d.draftId)}.schedule" data-keep data-pursuit-sched aria-label="Schedule">${options(SCHED_OPTS, schedValue(d))}</select>`
    + `<span data-sched-oneoff${rec ? ' hidden' : ''}>${field(d, 'effortHours', `type="number" min="1" max="1000" value="${Math.max(1, Math.round(d.effortHours || 1))}" aria-label="Effort in hours" class="num"${rec ? ' disabled' : ''}`)}h</span>`
    + `<span data-sched-rec${rec ? '' : ' hidden'}><select id="dr-${esc(d.draftId)}-sessionMinutes" name="${esc(d.draftId)}.sessionMinutes" data-keep aria-label="Session length"${rec ? '' : ' disabled'}>${options(SESS_MINS, sm)}</select>`
    + `<input id="dr-${esc(d.draftId)}-timesPerWeek" name="${esc(d.draftId)}.timesPerWeek" data-keep type="number" min="1" max="7" value="${tpw}" aria-label="Times per week" class="num" data-sched-weekly${schedValue(d) === 'weekly' ? '' : ' hidden disabled'}></span></div>`;
};

const sessionCell = (d) => {
  const rec = d.scheduleType === 'recurring';
  return `<span data-sched-sess${rec ? ' hidden' : ''}>${field(d, 'minSession', `type="number" min="1" max="12" value="${d.minSession}" aria-label="Shortest session (h)" class="num"${rec ? ' disabled' : ''}`)}–${field(d, 'maxSession', `type="number" min="1" max="12" value="${d.maxSession}" aria-label="Longest session (h)" class="num"${rec ? ' disabled' : ''}`)}</span>`
    + `<span class="muted" data-sched-sess-na${rec ? '' : ' hidden'}>—</span>`;
};

const draftRow = (d, titles, removable = true, existing = new Set()) => `<tr data-draft="${esc(d.draftId)}">
  <td><select id="dr-${esc(d.draftId)}-kind" name="${esc(d.draftId)}.kind" data-keep aria-label="Kind">${kindOptions(d.kind)}</select></td>
  <td>${field(d, 'title', `value="${esc(d.title)}" aria-label="Title" required`)}${notes(d, titles, existing)}</td>
  <td class="nowrap">${effortCell(d)}</td>
  <td>${field(d, 'deadline', `type="date" value="${esc(d.deadline ?? '')}" aria-label="Deadline"`)}</td>
  <td class="nowrap">${sessionCell(d)}</td>
  <td><textarea id="dr-${esc(d.draftId)}-resources" name="${esc(d.draftId)}.resources" data-keep rows="3" aria-label="Links (one per line)">${esc(resourcesOf(d).join('\n'))}</textarea></td>
  ${removable ? dropCell(d) : ''}
</tr>`;

const rowLabel = (drafts, w) => { const k = drafts.findIndex((d) => d.draftId === w.draftId); return k < 0 ? '' : `Row ${k + 1} (${drafts[k].title}): `; };
const warningList = (warnings, drafts) => (warnings.length
  ? `<ul class="warnings">${warnings.map((w) => `<li data-field="${esc(w.field)}">${esc(rowLabel(drafts, w) + w.message)}</li>`).join('')}</ul>` : '');

const draftForm = (intake, pursuits) => {
  const titles = Object.fromEntries(intake.drafts.map((d) => [d.draftId, d.title]));
  const existing = new Set(pursuits.map((p) => p.title.trim().toLowerCase()));
  const n = intake.drafts.length;
  return `<form class="panel" data-form="intake-save" id="intake-drafts">
  <h2 class="sec">Check what I understood</h2>
  <div class="table-wrap"><table class="ptable"><thead><tr><th>Kind</th><th>Title</th><th>Schedule / Effort</th><th>Deadline</th><th>Session (h)</th><th>Links</th><th></th></tr></thead>
  <tbody>${intake.drafts.map((d) => draftRow(d, titles, true, existing)).join('')}</tbody></table></div>
  ${warningList(intake.warnings ?? [], intake.drafts)}
  <div class="row"><button type="submit" class="btn accent"${n ? '' : ' disabled'}>Save ${n} pursuit${n === 1 ? '' : 's'}</button>
  <button type="button" class="btn" data-action="draft-add">Add a row</button><button type="button" class="btn" data-action="intake-discard">Discard</button></div>
</form>`;
};

const effortLabel = (p) => {
  if (p.scheduleType !== 'recurring') return `${p.effortHours}h`;
  const r = p.recurrence ?? { cadence: 'daily', sessionMinutes: 30 };
  const cad = r.cadence === 'daily' ? 'Daily' : r.cadence === 'weekdays' ? 'Weekdays' : r.cadence === 'weekly' ? `${r.timesPerWeek}×/wk` : 'Custom';
  return `${cad} · ${formatDuration(r.sessionMinutes)}`;
};

const progressCell = (p, items, today) => {
  const g = pursuitProgress(p, items, today);
  if (g.recurring) {
    return `<span class="prog"><span class="bar"><span style="width:${g.pct}%"></span></span>${g.sessionsDone}/${g.targetSessions} days</span>${g.sessionsPlanned ? `<small class="muted">${g.sessionsPlanned} planned</small>` : ''}`;
  }
  return `<span class="prog"><span class="bar"><span style="width:${g.pct}%"></span></span>${g.done}/${p.effortHours}h</span>${g.planned ? `<small class="muted">${g.planned}h planned</small>` : ''}`;
};

const pursuitRow = (p, items, today) => `<tr data-pursuit="${esc(p.id)}">
  <td><span class="tag">${esc(p.kind)}</span> ${esc(p.title)}</td><td class="nowrap">${esc(effortLabel(p))}</td><td class="nowrap">${esc(p.deadline ?? '—')}</td>
  <td>${progressCell(p, items, today)}</td><td class="links">${links(p)}</td>
  <td class="nowrap"><button type="button" class="chip-btn" data-action="pursuit-edit" data-id="${esc(p.id)}">Edit</button>
  <button type="button" class="chip-btn" data-action="pursuit-del" data-id="${esc(p.id)}" data-confirm>Delete</button></td>
</tr>`;

const editForm = (p) => `<form class="panel" data-form="pursuit-save" data-id="${esc(p.id)}">
  <h2 class="sec">Edit “${esc(p.title)}”</h2>
  <div class="table-wrap"><table class="ptable"><tbody>${draftRow({ ...p, draftId: `pe-${p.id}`, prerequisites: [] }, {}, false)}</tbody></table></div>
  <div class="row"><button type="submit" class="btn accent">Save</button><button type="button" class="btn" data-action="pursuit-cancel">Cancel</button></div>
</form>`;

const pursuitTable = (pursuits, items, canAdd, today) => `<section class="panel">
  <h2 class="sec">Pursuits</h2>
  ${pursuits.length ? `<div class="table-wrap"><table class="ptable" id="pursuit-table"><thead><tr><th>Pursuit</th><th>Effort</th><th>Due</th><th>Done</th><th>Links</th><th></th></tr></thead>
  <tbody>${pursuits.map((p) => pursuitRow(p, items, today)).join('')}</tbody></table></div>`
    : '<p class="empty">No pursuits yet. Describe your goals above, or add a row by hand.</p>'}
  ${canAdd ? '<div class="row"><button type="button" class="btn" data-action="draft-add">Add a pursuit by hand</button></div>' : ''}
</section>`;

export const planView = ({ pursuits, items, intake, intakeModel, editingPursuit, arrangement, planModel, planCap, intakeRound = 0, today = '', nowHour = -1, availability = [], freeEditorOpen = false, displayHours, editingFreeRange = null }) => {
  const active = [...pursuits].sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.title.localeCompare(b.title));
  const editing = pursuits.find((p) => p.id === editingPursuit);
  return `<div class="plan">${intakePanel(intake, intakeModel, intakeRound)}${intake?.drafts ? draftForm(intake, pursuits) : ''}${editing ? editForm(editing) : ''}`
    + `${pursuitTable(active, items, !intake?.drafts, today)}${pursuits.length ? planWeekPanel({ arrangement, planModel, planCap, today, nowHour, availability, freeEditorOpen, displayHours, editingFreeRange }) : ''}</div>`;
};
