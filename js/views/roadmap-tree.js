// Breakdown tree (T7): Month zoom (goals → milestones → pursuits) and Week zoom (targets per pursuit per week).
// Every input carries data-rm (collection), data-key and data-field; a change pins the row and re-runs the checks.
import { esc } from '../lib/html.js';
import { milestoneEffort, weeksIn, roadmapChecks } from '../lib/roadmap.js';
import { weekCapacity, weekKeyOf, mondayOf, horizonEnd } from '../lib/roadmap-weeks.js';
import { addDays } from '../lib/dates.js';
import { formatShort } from '../lib/format.js';

const input = (kind, key, field, value, attrs = '') => `<input data-rm="${kind}" data-key="${esc(key)}" data-field="${field}" value="${esc(value ?? '')}" ${attrs}>`;
const remove = (kind, key, label) => `<button type="button" class="icon-btn" data-action="rm-remove" data-kind="${kind}" data-key="${esc(key)}" aria-label="Remove ${esc(label)}">✕</button>`;
const hit = (violations, field, key) => violations.some((x) => x.path?.[field] === key);

const pursuitRow = (p, violations) => `<tr class="rm-pursuit${p.pinned ? ' pinned' : ''}${hit(violations, 'pursuit', p.key) ? ' over' : ''}" data-pursuit="${esc(p.key)}">
  <td></td><td>↳ ${input('pursuits', p.key, 'title', p.title, `aria-label="Pursuit title"`)}</td>
  <td>${input('pursuits', p.key, 'effortHours', p.effortHours, 'type="number" min="1" max="1000" class="num" aria-label="Pursuit effort (h)"')}</td>
  <td colspan="2">${input('pursuits', p.key, 'deadline', p.deadline, 'type="date" aria-label="Pursuit deadline"')}</td><td>${remove('pursuits', p.key, p.title)}</td></tr>`;

const milestoneRow = (tree, ctx, g, m, violations) => {
  const effort = milestoneEffort(tree, m);
  const weeks = weeksIn(g, ctx, m.month);
  const over = hit(violations, 'milestone', m.key);
  const own = tree.pursuits.filter((p) => p.milestoneKey === m.key);
  return `<tr class="rm-ms${m.pinned ? ' pinned' : ''}${over ? ' over' : ''}" data-milestone="${esc(m.key)}">
  <td>${input('milestones', m.key, 'month', m.month, 'type="month" aria-label="Month"')}</td>
  <td>${input('milestones', m.key, 'title', m.title, 'aria-label="Milestone"')}</td>
  <td>${own.length ? `<span class="num-ro" title="Sum of its pursuits">${effort}</span>` : input('milestones', m.key, 'effortHours', m.effortHours, 'type="number" min="0" class="num" aria-label="Milestone effort (h)"')}</td>
  <td class="nowrap">${weeks > 0 ? `${(effort / weeks).toFixed(1)}h/wk <span class="muted">of ${g.weeklyBudgetHours}</span>` : '—'}</td>
  <td>${over ? '<span class="tag bad">over</span>' : '<span class="tag ok">fits</span>'}</td><td>${remove('milestones', m.key, m.title)}</td></tr>
  ${own.map((p) => pursuitRow(p, violations)).join('')}`;
};

const goalRows = (tree, ctx, violations) => tree.goals.map((g) => `<tr class="rm-goal${hit(violations, 'goal', g.key) ? ' over' : ''}" data-goal="${esc(g.key)}">
  <td colspan="2">${input('goals', g.key, 'title', g.title, 'aria-label="Goal" class="goal-title"')} <span class="muted">→</span> ${input('goals', g.key, 'targetDate', g.targetDate, 'type="date" aria-label="Target date"')}</td>
  <td colspan="3">budget ${input('goals', g.key, 'weeklyBudgetHours', g.weeklyBudgetHours, 'type="number" min="1" max="84" class="num" aria-label="Weekly budget (h)"')} h/week</td>
  <td>${remove('goals', g.key, g.title)}</td></tr>
  ${tree.milestones.filter((m) => m.goalKey === g.key).map((m) => milestoneRow(tree, ctx, g, m, violations)).join('')}
  <tr><td colspan="6"><button type="button" class="btn small" data-action="rm-add-ms" data-goal="${esc(g.key)}">+ Add month</button></td></tr>`).join('');

const monthTable = (tree, ctx, violations) => `<table class="ptable rm-tree" id="rm-month"><thead><tr><th>Month</th><th>Milestone / pursuit</th><th>Effort h</th><th>Pace</th><th></th><th></th></tr></thead>
  <tbody>${goalRows(tree, ctx, violations)}</tbody></table>`;

const weeks = (ctx) => {
  const [first, last] = [weekKeyOf(ctx.today), weekKeyOf(horizonEnd(ctx.today))];
  const out = (w) => (w > last ? [] : [w, ...out(weekKeyOf(addDays(mondayOf(w), 7)))]);
  return out(first);
};

const targetCell = (tree, p, w) => {
  const t = tree.weekTargets.find((x) => x.pursuitKey === p.key && x.weekKey === w);
  return `<td class="${t?.pinned ? 'pinned' : ''}"><input data-rm="target" data-key="${esc(p.key)}" data-week="${w}" value="${t?.hours ?? 0}" type="number" min="0" max="84" class="num" aria-label="${esc(p.title)} ${w}"></td>`;
};

const weekTable = (tree, ctx) => {
  const ws = weeks(ctx);
  const total = (w) => tree.weekTargets.filter((t) => t.weekKey === w).reduce((a, t) => a + t.hours, 0);
  const foot = ws.map((w) => { const [h, free] = [total(w), weekCapacity(ctx, w)]; return `<td class="${h > free ? 'over' : ''}" data-week-total="${w}">${h}/${free}h</td>`; }).join('');
  return `<table class="ptable rm-tree" id="rm-week"><thead><tr><th>Pursuit</th>${ws.map((w) => `<th>${w}<br><small class="muted">${esc(formatShort(mondayOf(w)))}</small></th>`).join('')}</tr></thead>
  <tbody>${tree.pursuits.map((p) => `<tr><td>${esc(p.title)}</td>${ws.map((w) => targetCell(tree, p, w)).join('')}</tr>`).join('')}</tbody>
  <tfoot><tr><td>Total / free</td>${foot}</tr><tr><td colspan="${ws.length + 1}" class="muted">Weekly targets cover this month and next. Later months stay at month level. Typed values are pinned (📌); the rest re-spread.</td></tr></tfoot></table>`;
};

const checks = (r) => `<ul class="checks" id="roadmap-checks">${roadmapChecks(r.tree, r.ctx, r.violations)
  .map((c) => `<li class="${c.ok ? 'ok' : 'bad'}" data-check="${c.id}">${c.ok ? '✓' : '✗'} ${esc(c.text)}</li>`).join('')}</ul>`;

const acceptLabel = (r) => (r.violations.length ? `Accept anyway (${r.violations.length} problem${r.violations.length === 1 ? '' : 's'})` : 'Accept plan');
const SOURCE = { llm: 'as proposed', repaired: 'fixed in 1 repair round', repair_failed: '1 repair round did not fix every check: fix the red rows' };
const ZOOMS = [['month', 'Month'], ['week', 'Week']];

export const treePanel = (r, zoom) => `<section class="panel" id="breakdown">
  <div class="row"><h2 class="sec">Breakdown</h2><span class="tag ai" id="rm-source">${esc(r.model)} · ${esc(SOURCE[r.source] ?? SOURCE.llm)}${r.edited ? ' · edited by you' : ''}</span>
  <span class="spacer"></span><span class="seg" role="group" aria-label="Zoom">${ZOOMS.map(([z, l]) => `<button type="button" data-action="rm-zoom" data-zoom="${z}" aria-pressed="${zoom === z}">${l}</button>`).join('')}</span></div>
  <div class="table-wrap">${zoom === 'week' ? weekTable(r.tree, r.ctx) : monthTable(r.tree, r.ctx, r.violations)}</div>
  ${checks(r)}
  ${r.warnings.length ? `<ul class="warnings">${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
  <div class="row"><button type="button" class="btn accent" data-action="rm-accept"${r.status === 'accepting' || !r.tree.goals.length ? ' disabled' : ''}>${esc(acceptLabel(r))}</button>
  <button type="button" class="btn" data-action="rm-undo"${r.history.length ? '' : ' disabled'}>Undo edit</button>
  <button type="button" class="btn" data-action="rm-discard">Discard</button></div>
</section>`;
