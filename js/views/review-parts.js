// Review building blocks: figures, per-day chart, lists, reasons.
import { esc } from '../lib/html.js';
import { formatShort, formatDayName } from '../lib/format.js';
import { hourLabel } from '../lib/dates.js';

const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

export const figures = (s, thoughtCount) => {
  const open = s.openItems.length;
  const seg = (cls, n, label) => (n ? `<span class="${cls}" style="width:${pct(n, s.planned)}%" title="${label}: ${n}"></span>` : '');
  return `<section class="rv-fig">
  <div class="rv-big"><span class="pct">${Math.round(s.rate * 100)}<small>%</small></span><span class="lbl">completed</span></div>
  <div class="rv-bar-wrap">
    <div class="stackbar" role="img" aria-label="${s.done} done, ${open} still open, ${s.movedOut} moved out of ${s.planned} planned">
      ${seg('b-done', s.done, 'Done')}${seg('b-open', open, 'Still open')}${seg('b-out', s.movedOut, 'Moved out')}
    </div>
    <dl class="nums">
      <div><dt><i class="k b-done"></i>Done</dt><dd>${s.done}<small> of ${s.planned}</small></dd></div>
      <div><dt><i class="k b-open"></i>Still open</dt><dd>${open}</dd></div>
      <div><dt><i class="k b-out"></i>Moved out</dt><dd>${s.movedOut}</dd></div>
      <div><dt>Deferrals</dt><dd>${s.deferEvents.length}</dd></div>
      <div><dt>Thoughts</dt><dd>${thoughtCount}</dd></div>
    </dl>
  </div>
</section>`;
};

export const seriesChart = (series, today) => {
  const max = Math.max(1, ...series.map((d) => d.planned + d.deferred));
  const many = series.length > 10;
  const col = (d, i) => {
    const label = many ? (i % 5 === 0 || d.key === today ? Number(d.key.slice(8)) : '') : formatDayName(d.key);
    return `<div class="sc-col${d.key === today ? ' today' : ''}" title="${formatShort(d.key)}: ${d.done}/${d.planned} done, ${d.deferred} deferred away">
    <div class="sc-bars" style="--h:${pct(d.planned, max)}%;--dh:${pct(d.deferred, max)}%">
      <span class="sc-def"></span><span class="sc-plan"><span class="sc-done" style="height:${pct(d.done, d.planned)}%"></span></span>
    </div>
    <span class="sc-lbl">${label}</span>
  </div>`;
  };
  return `<section class="rv-chart" aria-label="Tasks per day">
  <h2>Day by day</h2>
  <div class="sc" style="--n:${series.length}">${series.map(col).join('')}</div>
  <p class="legend"><i class="k b-done"></i>Done <i class="k b-open"></i>Planned <i class="k b-def"></i>Deferred away</p>
</section>`;
};

export const categoryBars = (byCategory) => `<div class="cats">${byCategory.filter((c) => c.planned).map((c) => `<div class="cat-row cat-${c.id}">
  <span class="cl">${c.label}</span><span class="ctrack"><span style="width:${pct(c.done, c.planned)}%"></span></span><span class="cv">${c.done}/${c.planned}</span>
</div>`).join('') || '<p class="empty">No tasks in this period.</p>'}</div>`;

const taskLine = (i) => `<li><button type="button" class="link" data-action="edit" data-id="${esc(i.id)}">${esc(i.title)}</button><span class="when">${i.date ? esc(formatShort(i.date)) : ''}${Number.isInteger(i.slot) ? ` ${hourLabel(i.slot)}` : ''}</span></li>`;

export const listBlock = (title, list, empty) => `<section class="rv-list"><h2>${title} <span class="count">${list.length}</span></h2>
  ${list.length ? `<ul>${list.slice(0, 30).map(taskLine).join('')}</ul>` : `<p class="empty">${empty}</p>`}</section>`;

const compEntry = ({ item, completedDate, fallback }) => `<li class="rv-comp-row">
  <div class="rv-comp-top"><button type="button" class="link" data-action="edit" data-id="${esc(item.id)}">${esc(item.title)}</button>
  <span class="when">${esc(formatShort(completedDate))}${fallback ? ' · 按计划日期' : ''}</span></div>
  ${item.completion?.accomplished ? `<p class="rv-comp-line"><b>做了什么：</b>${esc(item.completion.accomplished)}</p>` : ''}
  ${item.completion?.unfinished ? `<p class="rv-comp-line unf"><b>还没完成：</b>${esc(item.completion.unfinished)}</p>` : ''}
</li>`;

export const completionListBlock = (entries) => `<section class="rv-list rv-comp"><h2>完成记录 <span class="count">${entries.length}</span></h2>
  ${entries.length ? `<ul>${entries.slice(0, 30).map(compEntry).join('')}</ul>` : '<p class="empty">这一阶段还没有写完成记录。</p>'}</section>`;

export const deferBlock = (s) => {
  const max = Math.max(1, ...s.reasons.map((r) => r.count));
  const reasons = s.reasons.map((r) => `<div class="reason"><span class="rl">${esc(r.reason)}</span><span class="rtrack"><span style="width:${pct(r.count, max)}%"></span></span><span class="rcount">${r.count}</span></div>`).join('');
  const events = s.deferEvents.slice(0, 20).map((d) => `<li><span>${esc(d.title)}</span><span class="when">${d.fromDate ? esc(formatShort(d.fromDate)) : ''} → ${d.toDate ? esc(formatShort(d.toDate)) : 'Inbox'}</span><em>${esc(d.reason)}</em></li>`).join('');
  return `<section class="rv-list rv-defer"><h2>Deferred <span class="count">${s.deferEvents.length}</span></h2>
  ${s.deferEvents.length ? `<div class="reasons">${reasons}</div><ul class="devents">${events}</ul>` : '<p class="empty">Nothing deferred. Nice.</p>'}</section>`;
};
