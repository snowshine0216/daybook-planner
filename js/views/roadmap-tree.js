// Breakdown tree (T7): Month zoom (goals → milestones → pursuits) and Week zoom (targets per pursuit per week).
// Every input carries data-rm (collection), data-key and data-field; a change pins the row and re-runs the checks.
import { esc } from '../lib/html.js';
import { milestoneEffort, weeksIn } from '../lib/roadmap.js';
import { weekFree, weekKeyOf, mondayOf, horizonEnd } from '../lib/roadmap-weeks.js';
import { addDays } from '../lib/dates.js';
import { formatShort } from '../lib/format.js';
import { checksBlock, acceptRow, notesBlock } from './roadmap-checks.js';

const input = (kind, key, field, value, attrs = '') => `<input data-rm="${kind}" data-key="${esc(key)}" data-field="${field}" value="${esc(value ?? '')}" ${attrs}>`;
const remove = (kind, key, label) => `<button type="button" class="icon-btn" data-action="rm-remove" data-kind="${kind}" data-key="${esc(key)}" aria-label="Remove ${esc(label)}">✕</button>`;
const hits = (violations, field, key) => violations.filter((x) => x.path?.[field] === key);
const pin = (r) => (r.pinned ? ' pinned' : '');

// The row tag names the kind of problem (T7 grade N4); while rows are incomplete nothing else was checked.
const TAGS = { shape: 'incomplete', goal_dates: 'dates', month_outside: 'dates', pursuit_late: 'dates', pursuit_after: 'order', month_over_budget: 'over', goal_over_budget: 'over' };
const tag = (mine, all) => {
  if (mine.length) return `<span class="tag bad">${TAGS[mine[0].code] ?? 'check'}</span>`;
  return all.some((x) => x.code === 'shape') ? '<span class="tag">—</span>' : '<span class="tag ok">fits</span>';
};

const afterSelect = (tree, p) => `<select data-rm="pursuits" data-key="${esc(p.key)}" data-field="after" aria-label="${esc(p.title)} comes after">
  <option value="">no prerequisite</option>${tree.pursuits.filter((q) => q.key !== p.key).map((q) => `<option value="${esc(q.key)}"${q.key === p.after ? ' selected' : ''}>after ${esc(q.title)}</option>`).join('')}</select>`;
const links = (p) => ((p.resources ?? []).length ? `<div class="rm-links">${p.resources.map((l) => `<small>${esc(l)}</small>`).join(' ')}</div>` : '');

const pursuitRow = (tree, p, violations) => `<tr class="rm-pursuit${pin(p)}${hits(violations, 'pursuit', p.key).length ? ' over' : ''}" data-pursuit="${esc(p.key)}">
  <td></td><td>↳ ${input('pursuits', p.key, 'title', p.title, 'aria-label="Pursuit title"')}${links(p)}</td>
  <td>${input('pursuits', p.key, 'effortHours', p.effortHours, 'type="number" min="1" max="1000" step="1" class="num" aria-label="Pursuit effort (h)"')}</td>
  <td colspan="2">${input('pursuits', p.key, 'deadline', p.deadline, 'type="date" aria-label="Pursuit deadline"')} ${afterSelect(tree, p)}</td><td>${remove('pursuits', p.key, p.title)}</td></tr>`;

const effortCell = (tree, m, own) => (own.length ? `<span class="num-ro" title="Sum of its pursuits">${milestoneEffort(tree, m)}</span>`
  : input('milestones', m.key, 'effortHours', m.effortHours, 'type="number" min="0" step="1" class="num" aria-label="Milestone effort (h)"'));

const milestoneRow = (tree, ctx, g, m, violations) => {
  const weeks = weeksIn(g, ctx, m.month);
  const mine = hits(violations, 'milestone', m.key);
  const own = tree.pursuits.filter((p) => p.milestoneKey === m.key);
  return `<tr class="rm-ms${pin(m)}${mine.length ? ' over' : ''}" data-milestone="${esc(m.key)}">
  <td>${input('milestones', m.key, 'month', m.month, 'type="month" aria-label="Month"')}</td>
  <td>${input('milestones', m.key, 'title', m.title, 'aria-label="Milestone"')} <button type="button" class="btn small" data-action="rm-add-pursuit" data-milestone="${esc(m.key)}">+ Pursuit</button></td>
  <td>${effortCell(tree, m, own)}</td>
  <td class="nowrap">${weeks > 0 ? `${(milestoneEffort(tree, m) / weeks).toFixed(1)}h/wk <span class="muted">of ${g.weeklyBudgetHours}</span>` : '—'}</td>
  <td>${tag(mine, violations)}</td><td>${remove('milestones', m.key, m.title)}</td></tr>
  ${own.map((p) => pursuitRow(tree, p, violations)).join('')}`;
};

const goalRow = (tree, ctx, g, violations) => `<tr class="rm-goal${pin(g)}${hits(violations, 'goal', g.key).some((x) => !x.path.milestone) ? ' over' : ''}" data-goal="${esc(g.key)}">
  <td colspan="2">${input('goals', g.key, 'title', g.title, 'aria-label="Goal" class="goal-title"')}
  ${input('goals', g.key, 'startDate', g.startDate, 'type="date" aria-label="Start date"')} <span class="muted">→</span> ${input('goals', g.key, 'targetDate', g.targetDate, 'type="date" aria-label="Target date"')}</td>
  <td colspan="3">budget ${input('goals', g.key, 'weeklyBudgetHours', g.weeklyBudgetHours, 'type="number" min="1" max="84" step="1" class="num" aria-label="Weekly budget (h)"')} h/week</td>
  <td>${remove('goals', g.key, g.title)}</td></tr>
  ${tree.milestones.filter((m) => m.goalKey === g.key).map((m) => milestoneRow(tree, ctx, g, m, violations)).join('')}
  <tr><td colspan="6"><button type="button" class="btn small" data-action="rm-add-ms" data-goal="${esc(g.key)}">+ Add month</button></td></tr>`;

const monthTable = (tree, ctx, violations) => `<table class="ptable rm-tree" id="rm-month"><thead><tr><th>Month</th><th>Milestone / pursuit</th><th>Effort h</th><th>Pace</th><th></th><th></th></tr></thead>
  <tbody>${tree.goals.map((g) => goalRow(tree, ctx, g, violations)).join('')}</tbody>
  <tfoot><tr><td colspan="6"><button type="button" class="btn small" data-action="rm-add-goal">+ Add goal</button></td></tr></tfoot></table>`;

const weeks = (ctx) => {
  const [first, last] = [weekKeyOf(ctx.today), weekKeyOf(horizonEnd(ctx.today))];
  const out = (w) => (w > last ? [] : [w, ...out(weekKeyOf(addDays(mondayOf(w), 7)))]);
  return out(first);
};

// A week outside the pursuit's month..deadline cannot hold a target: the cell says so instead of reverting (T7 grade N7).
const windowOf = (tree, p, today) => {
  const month = tree.milestones.find((m) => m.key === p.milestoneKey)?.month;
  return [weekKeyOf(month && `${month}-01` > today ? `${month}-01` : today), p.deadline ? weekKeyOf(p.deadline) : ''];
};
const targetCell = (tree, ctx, p, w) => {
  const [from, to] = windowOf(tree, p, ctx.today);
  if (w < from || w > to) return '<td class="muted" title="Outside this pursuit’s dates">·</td>';
  const t = tree.weekTargets.find((x) => x.pursuitKey === p.key && x.weekKey === w);
  return `<td class="${t?.pinned ? 'pinned' : ''}"><input data-rm="target" data-key="${esc(p.key)}" data-week="${w}" value="${t?.hours ?? 0}" type="number" min="0" max="84" step="1" class="num" aria-label="${esc(p.title)} ${w}"></td>`;
};

const weekTable = (tree, ctx) => {
  const ws = weeks(ctx);
  const total = (w) => tree.weekTargets.filter((t) => t.weekKey === w).reduce((a, t) => a + t.hours, 0);
  const foot = ws.map((w) => { const [h, free] = [total(w), weekFree(ctx, w)]; return `<td class="${h > free ? 'over' : ''}" data-week-total="${w}">${h}/${free}h</td>`; }).join('');
  return `<table class="ptable rm-tree" id="rm-week"><thead><tr><th>Pursuit</th>${ws.map((w) => `<th>${w}<br><small class="muted">${esc(formatShort(mondayOf(w)))}</small></th>`).join('')}</tr></thead>
  <tbody>${tree.pursuits.map((p) => `<tr><td>${esc(p.title)}</td>${ws.map((w) => targetCell(tree, ctx, p, w)).join('')}</tr>`).join('')}</tbody>
  <tfoot><tr><td>Total / free</td>${foot}</tr><tr><td colspan="${ws.length + 1}" class="muted">Weekly targets cover this month and next. Later months stay at month level. Free time leaves out hours your other goals already hold. Typed values are pinned (📌); the rest re-spread.</td></tr></tfoot></table>`;
};

const SOURCE = { llm: 'as proposed', repaired: 'fixed in 1 repair round', repair_failed: '1 repair round did not fix every check: fix the red rows',
  repair_rejected: 'first answer: the repair changed what you asked, so it was not used' };
const sourceText = (r) => [SOURCE[r.source] ?? SOURCE.llm, r.kept ? 'your pinned rows kept' : '', r.edits ? 'edited by you' : ''].filter(Boolean).join(' · ');
const ZOOMS = [['month', 'Month'], ['week', 'Week']];

export const treePanel = (r, zoom) => `<section class="panel" id="breakdown">
  <div class="row"><h2 class="sec">Breakdown</h2><span class="tag ai" id="rm-source">${esc(r.model)} · ${esc(sourceText(r))}</span>
  <span class="spacer"></span><span class="seg" role="group" aria-label="Zoom">${ZOOMS.map(([z, l]) => `<button type="button" data-action="rm-zoom" data-zoom="${z}" aria-pressed="${zoom === z}">${l}</button>`).join('')}</span></div>
  ${notesBlock(r)}
  <div class="table-wrap">${zoom === 'week' ? weekTable(r.tree, r.ctx) : monthTable(r.tree, r.ctx, r.violations)}</div>
  ${checksBlock(r)}
  ${r.warnings.length ? `<ul class="warnings">${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
  ${acceptRow(r)}
</section>`;
