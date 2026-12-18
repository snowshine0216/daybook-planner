// Compact, non-blocking completion summary sheet (R2, F1) — entity-scoped drafts & recovery bar.
import { esc } from '../lib/html.js';
import { hasCompletion } from '../lib/completion.js';

const field = (id, keep, name, label, placeholder, val) => `<label for="${id}">${label}</label>
  <textarea id="${id}" name="${name}" rows="2" maxlength="10000" placeholder="${placeholder}" data-keep="${esc(keep)}">${esc(val)}</textarea>`;

const actionsRow = (id, showClear, busy) => `<div class="comp-acts">
  ${showClear ? `<button type="button" class="btn small" data-action="comp-clear" data-id="${esc(id)}"${busy ? ' disabled' : ''}>Clear</button>` : ''}
  <span class="spacer"></span>
  <button type="button" class="btn small" data-action="comp-skip"${busy ? ' disabled' : ''}>Skip</button>
  <button type="submit" class="btn primary small"${busy ? ' disabled' : ''}>${busy ? 'Saving…' : 'Save'}</button>
</div>`;

const recoveryBar = (otherDrafts = []) => (otherDrafts.length ? `<div class="comp-drafts" aria-label="未保存的完成记录">
  <span class="muted">未保存草稿：</span>${otherDrafts.map((t) => `<button type="button" class="chip-btn" data-action="comp-resume" data-id="${esc(t.id)}">${esc(t.title)}</button>`).join('')}
</div>` : '');

export const completionSheetView = ({ item, draft, error, busy, otherDrafts = [] }) => {
  if (!item) return '';
  const acc = draft?.accomplished ?? item.completion?.accomplished ?? '';
  const unf = draft?.unfinished ?? item.completion?.unfinished ?? '';
  return `<form id="completion-form" class="comp-card" data-id="${esc(item.id)}">
  <div class="comp-head">
    <div><p class="comp-kicker">已完成 · Completion summary</p><h3 class="comp-title">${esc(item.title)}</h3></div>
    <button type="button" class="btn small" data-action="comp-skip">Skip</button>
  </div>
  ${recoveryBar(otherDrafts)}
  <p class="comp-hint">这次工作时段已结束。任务本身还没做完？可重新打开或延期。</p>
  ${field('comp-acc', `comp:${item.id}:accomplished`, 'accomplished', '做了什么？', '例如：完成了两个方案的对比分析', acc)}
  ${field('comp-unf', `comp:${item.id}:unfinished`, 'unfinished', '还有什么没完成？', '例如：还没确认客户最看重的指标', unf)}
  ${error ? `<p class="comp-err" role="alert">${esc(error)}</p>` : ''}
  ${actionsRow(item.id, hasCompletion(item), busy)}
</form>`;
};
