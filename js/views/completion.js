// Compact, non-blocking completion summary sheet (R2) — rendered outside the timeline grid.
import { esc } from '../lib/html.js';
import { hasCompletion } from '../lib/completion.js';

const field = (id, name, label, placeholder, val) => `<label for="${id}">${label}</label>
  <textarea id="${id}" name="${name}" rows="2" maxlength="10000" placeholder="${placeholder}" data-keep>${esc(val)}</textarea>`;

const actionsRow = (id, showClear, busy) => `<div class="comp-acts">
  ${showClear ? `<button type="button" class="btn small" data-action="comp-clear" data-id="${esc(id)}"${busy ? ' disabled' : ''}>Clear</button>` : ''}
  <span class="spacer"></span>
  <button type="button" class="btn small" data-action="comp-skip"${busy ? ' disabled' : ''}>Skip</button>
  <button type="submit" class="btn primary small"${busy ? ' disabled' : ''}>${busy ? 'Saving…' : 'Save'}</button>
</div>`;

export const completionSheetView = ({ item, draft, error, busy }) => {
  if (!item) return '';
  const acc = draft?.accomplished ?? item.completion?.accomplished ?? '';
  const unf = draft?.unfinished ?? item.completion?.unfinished ?? '';
  return `<form id="completion-form" class="comp-card" data-id="${esc(item.id)}">
  <div class="comp-head">
    <div><p class="comp-kicker">已完成 · Completion summary</p><h3 class="comp-title">${esc(item.title)}</h3></div>
    <button type="button" class="btn small" data-action="comp-skip">Skip</button>
  </div>
  <p class="comp-hint">这次工作时段已结束。任务本身还没做完？可重新打开或延期。</p>
  ${field('comp-acc', 'accomplished', '做了什么？', '例如：完成了两个方案的对比分析', acc)}
  ${field('comp-unf', 'unfinished', '还有什么没完成？', '例如：还没确认客户最看重的指标', unf)}
  ${error ? `<p class="comp-err" role="alert">${esc(error)}</p>` : ''}
  ${actionsRow(item.id, hasCompletion(item), busy)}
</form>`;
};
