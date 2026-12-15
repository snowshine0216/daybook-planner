// Plan view: goals in (LLM intake → drafts you check and edit), pursuits out, each with progress from linked tasks.
import { esc } from '../lib/html.js';
import { KINDS, pursuitProgress } from '../lib/pursuits.js';
import { MODELS } from './plan-models.js';
import { planWeekPanel } from './plan-week.js';
const options = (list, current) => list.map(([v, label]) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(label)}</option>`).join('');
const kindOptions = (current) => options(KINDS.map((k) => [k, k]), current);
const isHttp = (u) => /^https?:\/\//i.test(u);
const links = (urls) => urls.map((u) => (isHttp(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.replace(/^https?:\/\//, ''))}</a>` : esc(u))).join('<br>');

const statusLine = (intake) => {
  if (!intake) return '';
  if (intake.status === 'running') return 'Reading your goals…';
  if (intake.status === 'error') return `Could not read your goals: ${esc(intake.error)}`;
  return intake.ms != null ? `${esc(intake.model)} · ${(intake.ms / 1000).toFixed(1)}s` : '';
};

const intakePanel = (intake, model) => `<section class="panel plan-intake">
  <h2 class="sec">Your goals</h2>
  <p class="muted">Type or paste what you want to get through: books, courses, videos, skills. Links and dates are fine, English or 中文.</p>
  <label class="sr" for="intake-text">Your goals</label>
  <textarea id="intake-text" data-keep rows="6" placeholder="1. Read DDIA ch.1-3 by next Friday https://dataintensive.net/">${esc(intake?.text ?? '')}</textarea>
  <div class="row">
    <button type="button" class="btn primary" data-action="intake-run"${intake?.status === 'running' ? ' disabled' : ''}>Understand</button>
    <label class="muted" for="intake-model">Model</label><select id="intake-model" data-keep>${options(MODELS, model)}</select>
    <span class="muted" role="status" id="intake-status">${statusLine(intake)}</span>
  </div>
</section>`;

const field = (d, name, attrs) => `<input id="dr-${esc(d.draftId)}-${name}" name="${esc(d.draftId)}.${name}" data-keep ${attrs}>`;
const dropCell = (d) => `<td><button type="button" class="icon-btn" data-action="draft-drop" data-id="${esc(d.draftId)}" aria-label="Remove row">✕</button></td>`;
const draftRow = (d, titles, removable = true) => `<tr data-draft="${esc(d.draftId)}">
  <td><select id="dr-${esc(d.draftId)}-kind" name="${esc(d.draftId)}.kind" data-keep aria-label="Kind">${kindOptions(d.kind)}</select></td>
  <td>${field(d, 'title', `value="${esc(d.title)}" aria-label="Title" required`)}${d.prerequisites.length ? `<small class="muted">after ${esc(d.prerequisites.map((p) => titles[p] ?? p).join(', '))}</small>` : ''}</td>
  <td>${field(d, 'effortHours', `type="number" min="1" max="1000" value="${d.effortHours}" aria-label="Effort in hours" class="num"`)}</td>
  <td>${field(d, 'deadline', `type="date" value="${esc(d.deadline ?? '')}" aria-label="Deadline"`)}</td>
  <td class="nowrap">${field(d, 'minSession', `type="number" min="1" max="12" value="${d.minSession}" aria-label="Shortest session (h)" class="num"`)}–${field(d, 'maxSession', `type="number" min="1" max="12" value="${d.maxSession}" aria-label="Longest session (h)" class="num"`)}</td>
  <td>${field(d, 'resources', `value="${esc(d.resources.join(' '))}" aria-label="Links (space separated)"`)}</td>
  ${removable ? dropCell(d) : ''}
</tr>`;

const warningList = (warnings) => (warnings.length
  ? `<ul class="warnings">${warnings.map((w) => `<li data-field="${esc(w.field)}">${esc(w.message)}</li>`).join('')}</ul>` : '');

const draftForm = (intake) => {
  const titles = Object.fromEntries(intake.drafts.map((d) => [d.draftId, d.title]));
  const n = intake.drafts.length;
  return `<form class="panel" data-form="intake-save" id="intake-drafts">
  <h2 class="sec">Check what I understood</h2>
  <div class="table-wrap"><table class="ptable"><thead><tr><th>Kind</th><th>Title</th><th>Effort (h)</th><th>Deadline</th><th>Session (h)</th><th>Links</th><th></th></tr></thead>
  <tbody>${intake.drafts.map((d) => draftRow(d, titles)).join('')}</tbody></table></div>
  ${warningList(intake.warnings ?? [])}
  <div class="row"><button type="submit" class="btn accent"${n ? '' : ' disabled'}>Save ${n} pursuit${n === 1 ? '' : 's'}</button>
  <button type="button" class="btn" data-action="draft-add">Add a row</button><button type="button" class="btn" data-action="intake-discard">Discard</button></div>
</form>`;
};

const progressCell = (p, items) => {
  const g = pursuitProgress(p, items);
  return `<span class="prog"><span class="bar"><span style="width:${g.pct}%"></span></span>${g.done}/${p.effortHours}h</span>${g.planned ? `<small class="muted">${g.planned}h planned</small>` : ''}`;
};

const pursuitRow = (p, items) => `<tr data-pursuit="${esc(p.id)}">
  <td><span class="tag">${esc(p.kind)}</span> ${esc(p.title)}</td><td>${p.effortHours}h</td><td class="nowrap">${esc(p.deadline ?? '—')}</td>
  <td>${progressCell(p, items)}</td><td class="links">${links(p.resources)}</td>
  <td class="nowrap"><button type="button" class="chip-btn" data-action="pursuit-edit" data-id="${esc(p.id)}">Edit</button>
  <button type="button" class="chip-btn" data-action="pursuit-del" data-id="${esc(p.id)}" data-confirm>Delete</button></td>
</tr>`;

const editForm = (p) => `<form class="panel" data-form="pursuit-save" data-id="${esc(p.id)}">
  <h2 class="sec">Edit “${esc(p.title)}”</h2>
  <div class="table-wrap"><table class="ptable"><tbody>${draftRow({ ...p, draftId: `pe-${p.id}`, prerequisites: [] }, {}, false)}</tbody></table></div>
  <div class="row"><button type="submit" class="btn accent">Save</button><button type="button" class="btn" data-action="pursuit-cancel">Cancel</button></div>
</form>`;

const pursuitTable = (pursuits, items) => `<section class="panel">
  <h2 class="sec">Pursuits</h2>
  ${pursuits.length ? `<div class="table-wrap"><table class="ptable" id="pursuit-table"><thead><tr><th>Pursuit</th><th>Effort</th><th>Due</th><th>Done</th><th>Links</th><th></th></tr></thead>
  <tbody>${pursuits.map((p) => pursuitRow(p, items)).join('')}</tbody></table></div>`
    : '<p class="empty">No pursuits yet. Describe your goals above, or add a row by hand.</p>'}
  ${pursuits.length ? '' : '<div class="row"><button type="button" class="btn" data-action="draft-add">Add a pursuit by hand</button></div>'}
</section>`;

export const planView = ({ pursuits, items, intake, intakeModel, editingPursuit, arrangement, planModel, planCap }) => {
  const active = [...pursuits].sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.title.localeCompare(b.title));
  const editing = pursuits.find((p) => p.id === editingPursuit);
  return `<div class="plan">${intakePanel(intake, intakeModel)}${intake?.drafts ? draftForm(intake) : ''}${editing ? editForm(editing) : ''}${pursuitTable(active, items)}${pursuits.length ? planWeekPanel({ arrangement, planModel, planCap }) : ''}</div>`;
};
