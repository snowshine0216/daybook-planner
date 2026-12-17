// Overview (T13): KPIs, goals with their pursuits, every task with filters, the notes timeline, one search for tasks and notes.
import { esc } from '../lib/html.js';
import { hourLabel } from '../lib/dates.js';
import { formatShort, formatLong } from '../lib/format.js';
import { paceLabel } from '../lib/progress.js';
import { linkLabels, linkValue } from '../lib/notebook.js';
import { overviewKpis, goalRows, taskGoal, filterTasks, filterTimeline, goalOptions } from '../lib/overview.js';
import { kindBadge } from './thoughts.js';

const LIMIT = 200;
const more = (n) => (n > LIMIT ? `<p class="muted">Showing the first ${LIMIT}. Narrow the filters to see the rest.</p>` : '');
const TAG = { on_track: 'ok', behind: 'bad', at_risk: 'bad' };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const tile = (name, label, value, sub = '') => `<div class="kpi" data-kpi="${name}"><small class="muted">${label}</small><b>${esc(value)}</b>${sub ? `<small class="muted">${esc(sub)}</small>` : ''}</div>`;

const kpiTiles = (k) => `<div class="kpis ov-kpis">
  ${tile('week', 'Tasks this week', `${k.week.done} / ${k.week.total}`, k.week.total ? `${Math.round((k.week.done / k.week.total) * 100)}% done` : 'nothing dated this week')}
  ${tile('goal-hours', 'Goal hours this week', `${k.goalHours.done}h`, `of ${k.goalHours.target}h targeted this week`)}
  ${tile('overdue', 'Overdue', String(k.open.overdue), 'open, dated before today')}
  ${tile('inbox', 'Inbox', String(k.open.inbox), 'open, no date yet')}
  ${tile('notes', 'Notes', String(k.notes.total), `${plural(k.notes.learning, 'learning')} · ${plural(k.notes.thought, 'thought')} · ${plural(k.notes.question, 'question')}`)}
</div>`;

const select = (id, key, label, options, current) => `<label class="sr" for="${id}">${label}</label><select id="${id}" data-bind="${key}">${options.map(([v, text]) =>
  `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
const STATUS_OPTS = [['open', 'Open tasks'], ['done', 'Done tasks'], ['all', 'All tasks']];
const WHEN_OPTS = [['', 'Any time'], ['week', 'This week'], ['overdue', 'Overdue'], ['inbox', 'Inbox (no date)'], ['later', 'After this week']];

const filterBar = (f, goals) => `<div class="row ov-filters" role="search">
  <label class="sr" for="ov-q">Search tasks and notes</label>
  <input id="ov-q" type="search" data-bind="ovQuery" value="${esc(f.query)}" placeholder="Search tasks and notes" autocomplete="off">
  ${select('ov-goal', 'ovGoal', 'Goal', goalOptions(goals), f.goal)}
  ${select('ov-status', 'ovStatus', 'Status', STATUS_OPTS, f.status)}
  ${select('ov-when', 'ovWhen', 'When', WHEN_OPTS, f.when)}
</div>`;

const pursuitRow = ({ pursuit: p, progress: pr }) => `<tr class="ov-pursuit" data-pursuit-id="${esc(p.id)}"><td>↳ ${esc(p.title)}</td>
  <td>${pr.done} / ${p.effortHours}h · ${pr.planned}h scheduled</td><td class="muted">${esc(p.status ?? '')}</td><td></td></tr>`;
const looseRow = (pursuits) => `<tr class="ov-goal ov-loose"><td colspan="4">Pursuits with no goal</td></tr>${pursuits.map(pursuitRow).join('')}`;
const goalRow = ({ goal: g, progress: p, pursuits }) => (!g ? looseRow(pursuits) : `<tr class="ov-goal" data-goal-id="${esc(g.id)}">
  <td><button type="button" class="link" data-action="ov-goal" data-goal="${esc(g.id)}">${esc(g.title)}</button></td>
  <td><div class="bar"><i style="width:${Math.min(100, Math.round((p.done / Math.max(1, p.planned)) * 100))}%"></i></div>${p.done} / ${p.planned}h</td>
  <td class="ov-target">${esc(g.targetDate ?? '')}</td><td><span class="tag ${TAG[p.status]}" data-pace="${p.status}">${esc(paceLabel(p))}</span></td></tr>${pursuits.map(pursuitRow).join('')}`);
const goalsPanel = (rows) => `<section class="panel ov-goals"><h2 class="sec">Goals</h2>${rows.length
  ? `<div class="ov-wrap"><table><thead><tr><th>Goal / pursuit</th><th>Done</th><th>Target</th><th>Pace</th></tr></thead><tbody>${rows.map(goalRow).join('')}</tbody></table></div>`
  : '<p class="empty">No goals yet. Paste a roadmap in Goals.</p>'}</section>`;

const whenCell = (i) => (i.date ? `<button type="button" class="link" data-action="open-day" data-date="${esc(i.date)}">${esc(formatShort(i.date))}</button>${i.slot == null ? '' : ` · ${hourLabel(i.slot)}`}` : '<span class="muted">Inbox</span>');
const stateTags = (i, today) => [
  i.status === 'done' ? '<span class="tag ok">done</span>' : '',
  i.status === 'open' && i.date && i.date < today ? '<span class="tag bad">overdue</span>' : '',
  (i.defers ?? []).length ? `<span class="tag bad">deferred ×${i.defers.length}</span>` : '',
].join(' ');
const taskRow = (i, ctx) => {
  const g = ctx.goalOf(i);
  const p = ctx.pursuits.find((x) => x.id === i.pursuitId);
  return `<tr data-item-id="${esc(i.id)}"><td>${esc(i.title)} ${stateTags(i, ctx.today)}</td><td>${whenCell(i)}</td>
  <td>${g ? `${esc(g.title)} · ${esc(p.title)}` : '<span class="muted">—</span>'}</td></tr>`;
};
const tasksPanel = (shown, total, ctx) => `<section class="panel ov-tasks"><h2 class="sec">Tasks</h2>
  <p class="muted" id="ov-task-count">${shown.length} of ${total} tasks</p>${shown.length
  ? `<div class="ov-wrap"><table><thead><tr><th>Task</th><th>When</th><th>Goal</th></tr></thead><tbody>${shown.slice(0, LIMIT).map((i) => taskRow(i, ctx)).join('')}</tbody></table></div>${more(shown.length)}`
  : '<p class="empty">No tasks match these filters.</p>'}</section>`;

const noteRow = (n, labels) => `<li data-note-id="${esc(n.id)}">${kindBadge(n)} <span>${esc(n.text)}</span>${labels[linkValue(n.link)] ? ` <small class="note-link">${esc(labels[linkValue(n.link)])}</small>` : ''}</li>`;
const byDate = (notes) => [...new Set(notes.map((n) => n.date))].map((date) => ({ date, notes: notes.filter((n) => n.date === date) }));
const dayBlock = (d, labels) => `<div class="ov-day"><h3><button type="button" class="link" data-action="open-day" data-date="${esc(d.date)}">${esc(formatLong(d.date))}</button></h3>
  <ul>${d.notes.map((n) => noteRow(n, labels)).join('')}</ul></div>`;
const notesPanel = (shown, total, labels) => `<section class="panel ov-notes"><h2 class="sec">Notes</h2>
  <p class="muted" id="ov-note-count">${shown.length} of ${total} notes</p><small class="muted">Goal and search filter the notes; status and time filter only the tasks.</small>
  ${shown.length ? byDate(shown.slice(0, LIMIT)).map((d) => dayBlock(d, labels)).join('') + more(shown.length) : '<p class="empty">No notes match these filters.</p>'}</section>`;

export const overviewView = ({ data, ctx, today, filters = {} }) => {
  const f = { status: 'open', goal: '', when: '', query: '', ...filters };
  const tasks = filterTasks(data.items, f, data, today);
  const notes = filterTimeline(data.notes, f, data);
  const rowCtx = { today, goalOf: taskGoal(data), pursuits: data.pursuits };
  return `<div class="overview">${kpiTiles(overviewKpis(data, today))}${filterBar(f, data.goals)}${goalsPanel(goalRows(data, ctx))}
  <div class="ov-cols">${tasksPanel(tasks, data.items.length, rowCtx)}${notesPanel(notes, data.notes.length, linkLabels(data))}</div></div>`;
};
