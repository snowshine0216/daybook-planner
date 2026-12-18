// Week and Month 阶段回顾 view: dated experiment evidence, weekly links, and guided lessons (R9).
import { esc } from '../lib/html.js';
import { formatShort, formatTime } from '../lib/format.js';
import { dirtyOf } from '../lib/drafts.js';

const OUTCOME_LABEL = { tried: '试过了', 'not-tried': '没试', 'no-chance': '没遇到这个场景' };

const experimentRow = (e) => `<li class="retro-exp">
  <button type="button" class="link" data-action="open-reflect-hit" data-date="${esc(e.sourceDate)}" data-kind="day" data-mode="deep">${esc(formatShort(e.dueDate))}</button>
  <span class="retro-badge st-${e.outcome ?? 'unanswered'}">${e.outcome ? OUTCOME_LABEL[e.outcome] : '未回应'}</span>
  <span class="retro-txt">${esc(e.text)}${e.note ? ` — <em>${esc(e.note)}</em>` : ''}</span>
</li>`;

const weeklyLinks = (weeks) => (weeks.length ? `<div class="retro-sub">
  <h3>本月周回顾链接</h3>
  <ul>${weeks.map((w) => `<li><button type="button" class="link" data-action="open-reflect-hit" data-date="${esc(w.start)}" data-kind="week" data-mode="retro">${esc(formatShort(w.start))} – ${esc(formatShort(w.end))}${w.partial ? '（跨月周）' : ''}</button>
  <span class="muted">${esc(w.retro.nextMethod || w.retro.validAssumptions || w.retro.goalVsActual || '')}</span></li>`).join('')}</ul>
</div>` : '');

const retroField = (range, name, title, prompt, val) => `<div class="rf">
  <label for="rv-retro-${name}-${esc(range.id)}"><b>${title}</b> <span class="rf-sub">${prompt}</span></label>
  <textarea id="rv-retro-${name}-${esc(range.id)}" name="${name}" rows="3" maxlength="10000" data-keep="${esc(range.id)}:retro:${name}">${esc(val ?? '')}</textarea>
</div>`;

const prevBanner = (prev) => (prev ? `<aside class="rf-ctx">
  <strong>上一阶段计划尝试的新方法（${esc(formatShort(prev.start))} – ${esc(formatShort(prev.end))}）</strong>
  <p>${esc(prev.nextMethod)}</p>
</aside>` : '');

const retroForm = (range, retro, status) => `<form class="rf-grid" data-form="reflect-retro">
  ${retroField(range, 'goalVsActual', '目标与结果', '期待什么，实际怎样？', retro.goalVsActual)}
  ${retroField(range, 'attribution', '归因与类比', '当时相信什么？重来会调整什么？别的领域怎么做？', retro.attribution)}
  ${retroField(range, 'validAssumptions', '有效假设及成立条件', '在什么前提条件下才成立？避免乱用。', retro.validAssumptions)}
  ${retroField(range, 'falsifiedAssumptions', '被证伪的假设与要避免的行为', '哪些认知被证伪了？哪些行为以后坚决避免？', retro.falsifiedAssumptions)}
  ${retroField(range, 'nextMethod', '下阶段要试的新方法', '写下一条下一周/月要验证的新假设。', retro.nextMethod)}
  <div class="row"><button class="btn primary" type="submit">保存阶段回顾</button><span class="saved">${status?.savedAt ? `已保存 ${esc(formatTime(status.savedAt))}` : ''}</span></div>
</form>`;

export const reflectRetroView = ({ range, review, experiments, previousMethod, weeklyLinksList, status, drafts }) => {
  const retro = { ...(review?.retro ?? {}), ...(dirtyOf(drafts, `${range.id}:retro`) ?? {}) };
  const label = range.kind === 'week' ? '周回顾' : '月度回顾';
  return `<div class="rv-reflect retro-wrap">
  <div class="rf-head"><h2>阶段回顾 · ${label} <span class="when">${esc(formatShort(range.start))} – ${esc(formatShort(range.end))}</span></h2></div>
  ${status?.conflict || status?.error ? `<div class="rf-alert" role="alert"><p>${esc(status.error)}</p><div class="row"><button type="button" class="btn primary small" data-action="reflect-retry">合并并重试</button><button type="button" class="btn small" data-action="reflect-discard">放弃草稿查看最新</button></div></div>` : ''}
  ${prevBanner(previousMethod)}
  <div class="retro-sub"><h3>本阶段实验与验证 <span class="count">${experiments.length}</span></h3>
    ${experiments.length ? `<ul class="retro-exps">${experiments.map(experimentRow).join('')}</ul>` : '<p class="empty">本阶段还没有到期的每日实验。</p>'}</div>
  ${weeklyLinks(weeklyLinksList ?? [])}${retroForm(range, retro, status)}
</div>`;
};
