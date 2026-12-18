// Review view: summary of a day/week/month, reflection, Claude's read, recall.
import { esc } from '../lib/html.js';
import { formatShort, formatTime, capitalize } from '../lib/format.js';
import { figures, seriesChart, categoryBars, listBlock, deferBlock, completionListBlock } from './review-parts.js';
import { reflectDeepView } from './reflect-deep.js';
import { reflectGridView } from './reflect-grid.js';
import { reflectRetroView } from './reflect-retro.js';
import { noteList } from './thoughts.js';
import { dirtyOf } from '../lib/drafts.js';

const periodSwitch = (kind) => `<div class="seg" role="group" aria-label="Review period">${['day', 'week', 'month']
  .map((k) => `<button type="button" data-action="review-kind" data-kind="${k}" aria-pressed="${kind === k}">${capitalize(k)}</button>`).join('')}</div>`;

const DAY_MODES = [['quick', 'Quick'], ['deep', 'Reflect · 每日反思'], ['grid', '九宫格']];
const PERIOD_MODES = [['quick', 'Quick'], ['retro', '阶段回顾']];
const effectiveMode = (kind, mode) => {
  const list = kind === 'day' ? DAY_MODES : PERIOD_MODES;
  return list.some(([id]) => id === mode) ? mode : 'quick';
};
const modeSwitch = (kind, mode) => `<div class="seg" role="group" aria-label="Writing template">${(kind === 'day' ? DAY_MODES : PERIOD_MODES)
  .map(([id, lbl]) => `<button type="button" data-action="reflect-mode" data-mode="${id}" aria-pressed="${mode === id}">${lbl}</button>`).join('')}</div>`;

const field = (range, name, label, value) => `<div class="rf">
  <label for="rv-${name}-${esc(range.id)}">${label}</label>
  <textarea id="rv-${name}-${esc(range.id)}" name="${name}" rows="3" data-keep="${esc(range.id)}:quick:${name}">${esc(value ?? '')}</textarea>
</div>`;

const reflectForm = (range, review, drafts) => {
  const q = { ...(review ?? {}), ...(dirtyOf(drafts, `${range.id}:quick`) ?? {}) };
  return `<form class="rv-reflect" data-form="reflect">
  <h2>Reflection</h2>
  <div class="rf-grid">
    ${field(range, 'wins', 'What went well?', q.wins)}
    ${field(range, 'blockers', 'What got in the way?', q.blockers)}
    ${field(range, 'focus', `Focus for the next ${range.kind}`, q.focus)}
  </div>
  <div class="row"><button class="btn primary" type="submit">Save reflection</button>
  <span class="saved">${review?.updatedAt ? `Saved ${esc(formatShort(review.updatedAt.slice(0, 10)))} at ${esc(formatTime(review.updatedAt))}` : ''}</span></div>
</form>`;
};

const aiBody = (ai, review) => {
  if (ai?.status === 'thinking') return '<p class="muted">Claude is reading your period…</p>';
  if (ai?.text) return esc(ai.text);
  if (review?.summary) return esc(review.summary);
  return '<p class="muted">Claude reads this period\'s tasks, deferrals, thoughts and reflection, then suggests three small changes.</p>';
};

const aiBlock = (ai, range, review) => {
  const busy = ai?.status === 'thinking' || ai?.status === 'streaming';
  const canSave = ai?.status === 'done' && ai.text && ai.text !== review?.summary;
  return `<section class="rv-ai">
  <div class="rv-ai-head"><h2>Claude's read on this ${range.kind}</h2>
  ${busy ? '<button type="button" class="btn" data-action="ai-stop">Stop</button>'
    : `<button type="button" class="btn accent" data-action="ai-run">${ai?.text || review?.summary ? 'Ask again' : 'Summarize and suggest'}</button>`}</div>
  <div id="ai-out" class="ai-out${ai?.status === 'error' ? ' error' : ''}" aria-live="polite">${aiBody(ai, review)}</div>
  ${canSave ? '<button type="button" class="btn small" data-action="ai-save">Save with reflection</button>' : ''}
</section>`;
};

const recallHit = (r) => {
  const isReflect = r.kind === 'review' && r.reflectMode && r.reflectMode !== 'quick';
  const act = isReflect
    ? `data-action="open-reflect-hit" data-date="${esc(r.date ?? '')}" data-kind="${esc(r.reviewKind ?? 'day')}" data-mode="${esc(r.reflectMode)}"`
    : `data-action="open-day" data-date="${esc(r.date ?? '')}"`;
  return `<li><button type="button" class="hit" ${act}${r.date ? '' : ' disabled'}>
  <span class="kind k-${r.kind}">${capitalize(r.kind)}</span><span class="txt">${esc(r.text.length > 140 ? `${r.text.slice(0, 140)}…` : r.text)}</span><span class="when">${r.date ? esc(formatShort(r.date)) : 'Inbox'}</span>
</button></li>`;
};

const recallBlock = (query, results, past, ctx) => `<section class="rv-recall">
  <h2>Recall</h2>
  <label class="sr" for="recall-q">Search everything</label>
  <input id="recall-q" type="search" data-bind="recallQuery" value="${esc(query)}" placeholder="Search tasks, notes, reasons and reflections" autocomplete="off">
  ${query.trim().length >= 2 ? (results.length ? `<ul class="hits">${results.map(recallHit).join('')}</ul>` : '<p class="empty">Nothing found.</p>') : ''}
  ${past.length ? `<div class="otd">${past.map((g) => `<div class="otd-g"><h3>${g.label} <span>${esc(formatShort(g.key))}</span></h3>${noteList(g.notes, null, '', ctx)}</div>`).join('')}</div>` : ''}
</section>`;

const writingSection = (m, mode) => {
  if (mode === 'deep') return reflectDeepView(m);
  if (mode === 'grid') return reflectGridView(m);
  if (mode === 'retro') return reflectRetroView(m);
  return reflectForm(m.range, m.review, m.drafts);
};

export const reviewView = (m) => {
  const mode = effectiveMode(m.range.kind, m.reflectMode);
  return `<div class="rv">
  <div class="rv-top">${periodSwitch(m.range.kind)}${modeSwitch(m.range.kind, mode)}</div>
  <div class="rv-hero">${figures(m.stats, m.notes.length)}<section class="rv-catbox"><h2>By area</h2>${categoryBars(m.stats.byCategory)}</section></div>
  ${m.range.kind !== 'day' ? seriesChart(m.series, m.today) : ''}
  <div class="rv-cols">${listBlock('Done', m.stats.doneItems, 'Nothing checked off yet.')}${deferBlock(m.stats)}${listBlock('Still open', m.stats.openItems, 'Nothing left open.')}</div>
  ${completionListBlock(m.completedSummaries ?? [])}
  <div class="rv-two${mode !== 'quick' ? ' rv-wide' : ''}">${writingSection(m, mode)}${m.aiAvailable && mode === 'quick' ? aiBlock(m.ai, m.range, m.review) : ''}</div>
  <section class="rv-thoughts"><h2>Notes this ${m.range.kind} <span class="count">${m.notes.length}</span></h2>${noteList(m.notes, m.editingNote, 'No notes captured in this period.', m.noteCtx)}</section>
  ${recallBlock(m.recallQuery, m.recallResults, m.past, m.noteCtx)}
</div>`;
};
