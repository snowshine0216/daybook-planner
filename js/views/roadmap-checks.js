// Breakdown checks, notes and accept row (T7). A shortfall comes with options to pick (grade B1); a repair that changed
// what the user asked is named change by change; the model's own note is shown (N8); an incomplete tree cannot be saved (S3).
import { esc } from '../lib/html.js';
import { roadmapChecks } from '../lib/roadmap.js';
import { shortfallOptions } from '../lib/roadmap-guard.js';

const option = (o) => `<button type="button" class="btn small" data-action="rm-option" data-kind="${o.kind}" data-key="${esc(o.key)}" data-field="${o.field}" data-value="${esc(o.value)}">${esc(o.label)}</button>`;
const goalOf = (r, key) => r.tree.goals.find((g) => g.key === key)?.title ?? '';
const optionsFor = (r) => r.violations.filter((x) => x.code === 'goal_over_budget').map((x) => ({ goal: x.path.goal, list: shortfallOptions(r.tree, r.ctx, x.path.goal) }))
  .filter((x) => x.list.length).map((x) => `<li class="rm-options" data-goal-options="${esc(x.goal)}">${esc(goalOf(r, x.goal))} does not fit: ${x.list.map(option).join(' ')}
    <span class="muted">or cut scope by lowering an effort above.</span></li>`).join('');

const MARK = { true: ['ok', '✓'], false: ['bad', '✗'], null: ['skip', '–'] };
export const checksBlock = (r) => `<ul class="checks" id="roadmap-checks">${roadmapChecks(r.tree, r.ctx, r.violations)
  .map((c) => { const [cls, mark] = MARK[c.ok]; return `<li class="${cls}" data-check="${c.id}">${mark} ${esc(c.text)}</li>`; }).join('')}${optionsFor(r)}</ul>`;

export const notesBlock = (r) => [
  r.changes?.length ? `<div class="rm-changed" role="note"><b>The repair round tried to make it fit by changing what you asked, so its answer was not used:</b>
    <ul>${r.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul><span class="muted">Your plan is shown as first proposed. Pick a fix below or edit the rows.</span></div>` : '',
  r.notes ? `<p class="rm-notes"><span class="muted">Model’s note:</span> ${esc(r.notes)}</p>` : '',
].join('');

const shapeLeft = (r) => r.violations.some((x) => x.code === 'shape');
const acceptLabel = (r) => (shapeLeft(r) ? 'Complete the red rows to accept'
  : r.violations.length ? `Accept anyway (${r.violations.length} problem${r.violations.length === 1 ? '' : 's'})` : 'Accept plan');
export const acceptRow = (r) => `<div class="row"><button type="button" class="btn accent" data-action="rm-accept"${r.status === 'accepting' || !r.tree.goals.length || shapeLeft(r) ? ' disabled' : ''}>${esc(acceptLabel(r))}</button>
  <button type="button" class="btn" data-action="rm-undo"${r.history.length ? '' : ' disabled'}>Undo edit</button>
  <button type="button" class="btn" data-action="rm-discard">Discard</button></div>`;
