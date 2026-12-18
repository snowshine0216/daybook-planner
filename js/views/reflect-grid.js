// 9-cell journal & 对标 custom standard editor (R8).
import { esc } from '../lib/html.js';
import { formatShort, formatTime } from '../lib/format.js';
import { STANDARD_STARTERS, cellsForReview } from '../lib/reflect-grid.js';
import { nextDayOf } from '../lib/practice.js';

const excerpt = (s) => {
  const t = String(s ?? '').trim();
  return t ? (t.length > 44 ? `${t.slice(0, 44)}…` : t) : '点击填写…';
};

const gridTile = (cell, idx, selectedId) => `<button type="button" class="jg-tile${cell.id === selectedId ? ' active' : ''}${cell.text.trim() ? ' filled' : ''}" data-action="grid-select" data-cell="${esc(cell.id)}" aria-pressed="${cell.id === selectedId}">
  <span class="jg-num">${idx + 1}. ${esc(cell.title)}</span>
  <span class="jg-ex">${esc(excerpt(cell.text))}</span>
</button>`;

const standardEditor = (range, cell) => `<details class="rf-deeper jg-std"${cell.custom ? ' open' : ''}>
  <summary>对标 · 自定义这一格的标准</summary>
  <div class="jg-starters">${STANDARD_STARTERS.map((st) => `<button type="button" class="chip-btn" data-action="grid-starter" data-cell="${esc(cell.id)}" data-title="${esc(st.title)}" data-prompt="${esc(st.prompt)}">${esc(st.title)}</button>`).join('')}</div>
  <label for="jg-title-${esc(range.id)}-${esc(cell.id)}">格子标题</label>
  <input id="jg-title-${esc(range.id)}-${esc(cell.id)}" name="cellTitle" value="${esc(cell.title)}" maxlength="200">
  <label for="jg-prompt-${esc(range.id)}-${esc(cell.id)}">提问 / 行为标准</label>
  <input id="jg-prompt-${esc(range.id)}-${esc(cell.id)}" name="cellPrompt" value="${esc(cell.prompt)}" maxlength="500">
  <div class="row"><button type="button" class="btn small" data-action="grid-save-default">存为以后默认布局</button></div>
</details>`;

const gridForm = (range, active, expText, status) => `<form class="jg-editor" data-form="reflect-grid" data-cell="${esc(active.id)}">
  <div class="rf">
    <label for="jg-text-${esc(range.id)}-${esc(active.id)}"><b>${esc(active.title)}</b> <span class="rf-sub">${esc(active.prompt)}</span></label>
    <textarea id="jg-text-${esc(range.id)}-${esc(active.id)}" name="text" rows="5" maxlength="10000" data-keep>${esc(active.text)}</textarea>
  </div>
  ${standardEditor(range, active)}
  <div class="rf jg-next">
    <label for="jg-exp-${esc(range.id)}">从这一格提炼明天想试的做法（可选）</label>
    <input id="jg-exp-${esc(range.id)}" name="nextAction" value="${esc(expText)}" maxlength="1000" placeholder="下次遇到 ＿＿，我先 ＿＿。" data-keep>
    <label class="rf-remind"><input type="checkbox" name="remindTomorrow" value="1"${expText ? ' checked' : ''}><span>明天提醒我试一次（${esc(nextDayOf(range.start))}）</span></label>
  </div>
  <div class="row"><button class="btn primary" type="submit">保存九宫格</button><span class="saved">${status?.savedAt ? `已保存 ${esc(formatTime(status.savedAt))}` : ''}</span></div>
</form>`;

const alertBox = (status) => (status?.conflict || status?.error ? `<div class="rf-alert" role="alert"><p>${esc(status.error)}</p><div class="row"><button type="button" class="btn primary small" data-action="reflect-retry">合并并重试</button><button type="button" class="btn small" data-action="reflect-discard">放弃草稿查看最新</button></div></div>` : '');

export const reflectGridView = ({ range, review, gridTemplate, selectedCellId, status }) => {
  const cells = cellsForReview(review, gridTemplate);
  const active = cells.find((c) => c.id === selectedCellId) ?? cells[0];
  const expText = review?.experiment?.sourceMode === 'grid' ? review.experiment.text : '';
  return `<div class="rv-reflect jg-wrap">
  <div class="rf-head"><h2>九宫格 · 平常的一天也有东西可写 <span class="when">${esc(formatShort(range.start))}</span></h2></div>
  ${alertBox(status)}
  <div class="jg-grid" role="group" aria-label="九宫格目录">${cells.map((c, i) => gridTile(c, i, active.id)).join('')}</div>
  ${gridForm(range, active, expText, status)}
</div>`;
};
