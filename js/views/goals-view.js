// Goals tab (T7): paste a roadmap → breakdown tree; goal cards with pace (on track / behind N h / at risk) and a burn-up line.
import { esc } from '../lib/html.js';
import { goalProgress, paceLabel, burnup } from '../lib/progress.js';
import { treePanel } from './roadmap-tree.js';
import { MODELS } from './plan-models.js';
import { planFilePanel } from './plan-file.js';

const options = (current) => MODELS.map(([v, label]) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(label)}</option>`).join('');
const statusLine = (r) => (r?.status === 'running' ? 'Breaking it down (up to 2 min if the model is slow), then checking every month and week…'
  : r?.status === 'error' ? `Could not break it down: ${esc(r.error)}` : '');

// The roadmap box gets a new id after each accept, so the accepted text is not restored into it.
const roadmapPanel = (r, model, round) => `<section class="panel" id="roadmap-panel">
  <h2 class="sec">Roadmap</h2>
  <p class="muted">Paste a roadmap: one or more goals, Markdown or plain text, English or 中文.</p>
  <label class="sr" for="roadmap-text-${round}">Roadmap</label>
  <textarea id="roadmap-text-${round}" data-roadmap-text data-keep rows="10" placeholder="## Goal: … by June (~10h/week)&#10;- Dec: …&#10;- Jan: …">${esc(r?.text ?? '')}</textarea>
  <div class="row"><button type="button" class="btn primary" data-action="rm-run"${r?.status === 'ready' ? ' data-confirm="Replace the breakdown? (pinned rows stay)"' : ''}${r?.status === 'running' ? ' disabled' : ''}>Break it down</button>
  <label class="muted" for="roadmap-model">Model</label><select id="roadmap-model" data-keep>${options(model)}</select></div>
  <p class="muted" role="status" id="roadmap-status">${statusLine(r)}</p>
  <small class="muted">The model proposes months and pursuits. Code checks every month and week against your budget and free time, and plans the weekly targets. You can edit everything.</small>
</section>`;

const line = (pts, key, w, h, max) => pts.map((p, i) => (p[key] === null ? null : `${Math.round((i / Math.max(1, pts.length - 1)) * w)},${Math.round(h - (p[key] / max) * h)}`)).filter(Boolean).join(' ');
const burnSvg = (series) => {
  const max = Math.max(1, ...series.map((p) => p.planned));
  return `<svg class="burnup" viewBox="0 0 300 64" role="img" aria-label="Burn-up: planned (dashed) vs done">
    <polyline points="${line(series, 'planned', 300, 60, max)}" fill="none" stroke="var(--rule)" stroke-width="2" stroke-dasharray="4 3"/>
    <polyline points="${line(series, 'done', 300, 60, max)}" fill="none" stroke="var(--accent)" stroke-width="3"/></svg>
    <div class="burn-x">${series.map((p) => `<small>${esc(p.month.slice(5))}</small>`).join('')}</div>`;
};

const TAG = { on_track: 'ok', behind: 'bad', at_risk: 'bad' };
const goalCard = (g, data, ctx) => {
  const p = goalProgress(g, data, ctx);
  return `<section class="panel goal-card" data-goal-id="${esc(g.id)}"><div class="row"><h2 class="sec">${esc(g.title)}</h2><span class="spacer"></span>
    <span class="tag ${TAG[p.status]}" data-pace="${p.status}">${esc(paceLabel(p))}</span></div>
    <p class="muted">Done <b>${p.done}h</b> of ${p.expected}h expected by today · overall ${p.done} / ${p.planned}h · target ${esc(g.targetDate)} · ${g.weeklyBudgetHours}h/week</p>
    <div class="bar"><i style="width:${Math.min(100, Math.round((p.done / Math.max(1, p.planned)) * 100))}%"></i></div>${burnSvg(burnup(g, data, ctx))}</section>`;
};

export const goalsView = ({ goals, milestones, pursuits, items, weekTargets, roadmap, roadmapModel, rmZoom, round, ctx, planImport = null }) => {
  const outcome = goals.filter((g) => g.kind === 'outcome');
  const data = { milestones, pursuits, items, weekTargets };
  const open = roadmap?.status === 'ready' || roadmap?.status === 'accepting';
  return `<div class="plan goals-page"><div class="gp-left">${roadmapPanel(roadmap, roadmapModel, round)}${planFilePanel(planImport)}</div>
  <div class="gp-right">${outcome.length ? `<div class="goal-cards">${outcome.map((g) => goalCard(g, data, ctx)).join('')}</div>` : ''}
  ${open ? treePanel(roadmap, rmZoom) : outcome.length ? '' : '<p class="empty">No goals yet. Paste a roadmap and break it down.</p>'}</div></div>`;
};
