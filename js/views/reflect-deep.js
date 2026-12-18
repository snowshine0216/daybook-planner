// Daily Reflect view: yesterday's experiment check, task context picker, short prompts, 深入想一想, and local tips (R4/R6/R7, F4/F5).
import { esc } from '../lib/html.js';
import { formatShort, formatTime } from '../lib/format.js';
import { DEEP_STAGES, TIP_GROUPS, tipFor } from '../lib/reflect-prompts.js';
import { nextDayOf, experimentOwnedBy } from '../lib/practice.js';
import { dirtyOf } from '../lib/drafts.js';

const OUTCOME_BTNS = [
  ['tried', '试过了'],
  ['not-tried', '没试'],
  ['no-chance', '没遇到这个场景'],
];

const conflictBanner = (status) => (status?.conflict || status?.error ? `<div class="rf-alert" role="alert">
  <p>${esc(status.error)}</p>
  <div class="row"><button type="button" class="btn primary small" data-action="reflect-retry">合并并重试</button>
  <button type="button" class="btn small" data-action="reflect-discard">放弃草稿查看最新</button></div>
</div>` : '');

const followupCard = (due, range, fuDirty) => {
  if (!due) return '';
  const fu = due.followup;
  const shownText = fu ? fu.actionText : due.text;
  const sel = fuDirty?.outcome ?? fu?.outcome ?? '';
  const note = fuDirty?.note ?? fu?.note ?? '';
  return `<form class="rf-followup" data-form="reflect-followup">
  <p class="rf-kicker">昨日想试的做法 · ${esc(formatShort(due.sourceDate))}</p>
  <blockquote class="rf-quote">${esc(shownText)}</blockquote>
  <p class="rf-q">昨天想试的做法，用上了吗？</p>
  <div class="rf-outcomes" role="radiogroup" aria-label="昨天想试的做法，用上了吗？">
    ${OUTCOME_BTNS.map(([val, lbl]) => `<label class="rf-choice"><input id="rf-fu-${val}-${esc(range.id)}" type="radio" name="outcome" value="${val}" data-keep="${esc(range.id)}:followup:outcome:${val}"${sel === val ? ' checked' : ''} required><span>${lbl}</span></label>`).join('')}
  </div>
  <label for="rf-fu-note-${esc(range.id)}">结果怎样？下一次想调整什么？（可选）</label>
  <textarea id="rf-fu-note-${esc(range.id)}" name="note" rows="2" maxlength="10000" data-keep="${esc(range.id)}:followup:note">${esc(note)}</textarea>
  <div class="row"><button type="submit" class="btn primary small">记录结果</button>
  ${fu?.respondedAt ? `<span class="saved">已记录 ${esc(formatTime(fu.respondedAt))}</span>` : ''}</div>
</form>`;
};

const taskOption = (t, selected) => {
  const tag = t.completion ? ' · 有完成记录' : (t.defers?.length ? ' · 曾延期' : (t.status === 'done' ? ' · 已完成' : ' · 进行中'));
  return `<option value="${esc(t.id)}"${t.id === selected ? ' selected' : ''}>${esc(t.title)}${tag}</option>`;
};

const taskContextBox = (task) => {
  if (!task) return '';
  const c = task.completion;
  const def = task.defers?.at(-1);
  return `<aside class="rf-ctx">
  <strong>参考上下文：${esc(task.title)}</strong>
  ${c?.accomplished ? `<p><b>做了什么：</b>${esc(c.accomplished)}</p>` : ''}
  ${c?.unfinished ? `<p><b>还没完成：</b>${esc(c.unfinished)}</p>` : ''}
  ${def ? `<p><b>最近延期：</b>${esc(def.reason)}</p>` : ''}
</aside>`;
};

const tipDrawer = (tipState) => {
  if (!tipState?.open) {
    return '<div class="rf-tip-bar"><button type="button" class="btn small" data-action="reflect-tip-toggle">卡住了？给我一个提示</button></div>';
  }
  const tip = tipFor(tipState.groupId, tipState.index);
  return `<aside class="rf-tip-box" aria-live="polite">
  <div class="rf-tip-groups">${TIP_GROUPS.map((g) => `<button type="button" class="chip-btn${g.id === tip.groupId ? ' active' : ''}" data-action="reflect-tip-group" data-group="${g.id}">${g.label}</button>`).join('')}</div>
  <p class="rf-tip-body"><strong>${esc(tip.name)}</strong>　${esc(tip.text)}</p>
  <div class="row"><button type="button" class="btn small" data-action="reflect-tip-next">换一个</button>
  <button type="button" class="btn small" data-action="reflect-tip-close">收起</button></div>
</aside>`;
};

const promptField = (range, name, title, prompt, val, rows = 3) => `<div class="rf">
  <label for="rv-deep-${name}-${esc(range.id)}"><b>${title}</b> <span class="rf-sub">${prompt}</span></label>
  <textarea id="rv-deep-${name}-${esc(range.id)}" name="${name}" rows="${rows}" maxlength="10000" data-keep="${esc(range.id)}:deep:${name}">${esc(val ?? '')}</textarea>
</div>`;

const deeperStages = (range, deep) => `<details class="rf-deeper"${DEEP_STAGES.some((s) => deep?.[s.id]) ? ' open' : ''}>
  <summary>深入想一想（可选 · 按需展开）</summary>
  <div class="rf-grid">${DEEP_STAGES.map((s) => promptField(range, s.id, s.title, s.prompt, deep?.[s.id], 2)).join('')}</div>
</details>`;

const otherCueHint = (exp, sourceDate) => (experimentOwnedBy(exp, sourceDate, 'grid')
  ? `<p class="muted rf-cue-note">当前已由「九宫格」安排明日提醒：「${esc(exp.text)}」。勾选并填写「下一次」将替换为本页做法。</p>`
  : '');

const coreFields = (range, deep, nextDate, remindOn, exp) => `<details class="rf-promise"${deep.promiseCheck ? ' open' : ''}><summary>昨日承诺（可选检查）</summary>
    ${promptField(range, 'promiseCheck', '昨日承诺', '昨天答应别人的事，做到了吗？没做到的话，卡在哪里？下次答应前要确认什么？', deep.promiseCheck, 2)}
  </details>
  <div class="rf-grid">
    ${promptField(range, 'event', '一件小事', '发生了什么？结果怎样？', deep.event)}
    ${promptField(range, 'assumption', '原先的假设', '当时我以为只要怎么做，就会怎样？哪里和预期不同？', deep.assumption)}
    ${promptField(range, 'nextAction', '下一次', '下次遇到 ＿＿，我先 ＿＿。', deep.nextAction, 2)}
  </div>
  <label class="rf-remind"><input id="rf-remind-deep-${esc(range.id)}" type="checkbox" name="remindTomorrow" value="1" data-keep="${esc(range.id)}:deep:remindTomorrow"${remindOn ? ' checked' : ''}><span>明天提醒我试一次（将于 <b>${esc(nextDate)}</b> 提示，内容同「下一次」）</span></label>${otherCueHint(exp, range.start)}`;

const savedLine = (status, review) => (status?.savedAt
  ? `已保存 ${esc(formatTime(status.savedAt))}`
  : (review?.updatedAt ? `上次保存 ${esc(formatShort(review.updatedAt.slice(0, 10)))} ${esc(formatTime(review.updatedAt))}` : ''));

export const reflectDeepView = ({ range, review, dayTasks, dueExperiment, tipState, status, drafts }) => {
  const dirty = dirtyOf(drafts, `${range.id}:deep`);
  const deep = { ...(review?.deep ?? {}), ...(dirty ?? {}) };
  const chosenId = Object.hasOwn(dirty ?? {}, 'linkedTaskId') ? (dirty.linkedTaskId ?? '') : (review?.deep?.linkedTaskId ?? '');
  const remindOn = Object.hasOwn(dirty ?? {}, 'remindTomorrow') ? Boolean(dirty.remindTomorrow) : experimentOwnedBy(review?.experiment, range.start, 'deep');
  return `<div class="rf-deep-wrap">${followupCard(dueExperiment, range, dirtyOf(drafts, `${range.id}:followup`))}
  <form class="rv-reflect rf-deep" data-form="reflect-deep">
    <div class="rf-head"><h2>Reflect · 每日反思 <span class="when">${esc(formatShort(range.start))}</span></h2></div>
    ${conflictBanner(status)}
    <div class="rf-picker"><label for="rf-task-${esc(range.id)}">关联今日任务（可选参考，不会写入回答）</label>
      <select id="rf-task-${esc(range.id)}" name="linkedTaskId" data-reflect-task="1" data-keep="${esc(range.id)}:deep:linkedTaskId"><option value="">不关联具体任务</option>${dayTasks.map((t) => taskOption(t, chosenId)).join('')}</select></div>
    ${taskContextBox(dayTasks.find((t) => t.id === chosenId) ?? null)}
    ${coreFields(range, deep, nextDayOf(range.start), remindOn, review?.experiment)}
    ${deeperStages(range, deep)}${tipDrawer(tipState)}
    <div class="row"><button class="btn primary" type="submit">保存反思</button><span class="saved">${savedLine(status, review)}</span></div>
  </form></div>`;
};
