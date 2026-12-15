// Prototype v2 logic. Throwaway: it shows behaviour for review. The real pure versions are built TDD in js/lib.
// It is a classic script, not a module, because Chrome blocks module scripts on file://.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const download = (name, text, type) => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    a.click();
  };
  const fmtN = (n) => n.toLocaleString('en-US');

  // ---------- shell: tabs, deep links, segmented buttons, proposal cards ----------
  const show = (name) => {
    $$('[data-s]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.s === name)));
    $$('.screen').forEach((s) => s.classList.toggle('on', s.id === `s-${name}`));
  };
  $$('[data-s]').forEach((b) => b.addEventListener('click', () => { show(b.dataset.s); history.replaceState(null, '', `#${b.dataset.s}`); }));
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-goto]');
    if (go) { e.preventDefault(); show(go.dataset.goto); }
    const apply = e.target.closest('[data-apply]');
    if (apply) { apply.closest('[data-prop]').classList.add('applied'); apply.textContent = 'Applied · Undo'; }
    const segBtn = e.target.closest('.seg button');
    if (segBtn) $$('button', segBtn.parentElement).forEach((b) => b.setAttribute('aria-pressed', String(b === segBtn)));
  });

  // ---------- PLAN: editable week ----------
  const DAYS = ['Wed 16', 'Thu 17', 'Fri 18', 'Sat 19', 'Sun 20', 'Mon 21', 'Tue 22'];
  const HOURS = Array.from({ length: 15 }, (_, i) => i + 7);
  const P = {
    p1: { title: 'DDIA ch.1–3', short: 'DDIA', goal: 'LLM evals', effort: 6, due: 6 },
    p2: { title: 'makemore 1–2', short: 'makemore', goal: 'LLM evals', effort: 4, due: 5 },
    p3: { title: 'SQL window functions', short: 'SQL', goal: '—', effort: 5, due: 3 },
  };
  const BUSY = { '0-19': 'Dinner', '0-20': 'Dinner', '2-20': 'Concert', '2-21': 'Concert' };
  const key = (d, h) => `${d}-${h}`;
  const isWeekend = (d) => d === 3 || d === 4;
  const initialFree = () => new Set(DAYS.flatMap((_, d) => (isWeekend(d) ? [9, 10, 11, 14, 15, 16, 17] : [7, 19, 20, 21]).map((h) => key(d, h))));
  const SEED = [[0, 21, 'p1'], [1, 7, 'p1'], [1, 19, 'p3'], [1, 20, 'p3'], [2, 7, 'p3'], [2, 19, 'p2'], [3, 9, 'p3'], [3, 10, 'p3'], [3, 14, 'p1'], [4, 9, 'p1'], [4, 14, 'p2'], [4, 15, 'p2'], [5, 19, 'p1'], [5, 20, 'p2'], [6, 19, 'p1']];
  const seedBlocks = () => SEED.map(([d, h, p], i) => ({ id: `b${i}`, p, d, h, pin: false }));

  let plan = { free: initialFree(), blocks: seedBlocks(), cap: 3, mode: 'move', armed: false };
  const planUndo = [];
  const setPlan = (next) => { planUndo.push(plan); plan = { ...next, armed: false }; renderPlan(); };

  const planChecks = (s) => {
    const out = [];
    const bad = new Set();
    const onBusy = s.blocks.filter((b) => BUSY[key(b.d, b.h)]);
    onBusy.forEach((b) => bad.add(key(b.d, b.h)));
    out.push(onBusy.length ? { st: 'bad', t: `Overlaps a busy event: ${onBusy.map((b) => `${P[b.p].short} ${DAYS[b.d]} ${b.h}:00 (${BUSY[key(b.d, b.h)]})`).join(', ')}` }
      : { st: 'ok', t: `No overlap with ${Object.keys(BUSY).length} busy hours` });
    const outside = s.blocks.filter((b) => !BUSY[key(b.d, b.h)] && !s.free.has(key(b.d, b.h)));
    outside.forEach((b) => bad.add(key(b.d, b.h)));
    out.push(outside.length ? { st: 'bad', t: `Outside your free time: ${outside.map((b) => `${P[b.p].short} ${DAYS[b.d]} ${b.h}:00`).join(', ')}` }
      : { st: 'ok', t: 'All blocks are inside your free time' });
    const cells = s.blocks.reduce((m, b) => ({ ...m, [key(b.d, b.h)]: (m[key(b.d, b.h)] ?? 0) + 1 }), {});
    const dbl = Object.keys(cells).filter((k) => cells[k] > 1);
    dbl.forEach((k) => bad.add(k));
    if (dbl.length) out.push({ st: 'bad', t: `Two blocks in the same hour (${dbl.length})` });
    const perDay = DAYS.map((_, d) => s.blocks.filter((b) => b.d === d).length);
    const overCap = perDay.map((n, d) => [n, d]).filter(([n]) => n > s.cap);
    overCap.forEach(([, d]) => s.blocks.filter((b) => b.d === d).forEach((b) => bad.add(key(b.d, b.h))));
    out.push(overCap.length ? { st: 'bad', t: overCap.map(([n, d]) => `${DAYS[d]}: ${n}h > ${s.cap}h cap`).join(', ') }
      : { st: 'ok', t: `At most ${s.cap}h on every day` });
    const late = s.blocks.filter((b) => b.d > P[b.p].due);
    late.forEach((b) => bad.add(key(b.d, b.h)));
    out.push(late.length ? { st: 'bad', t: `After the deadline: ${late.map((b) => `${P[b.p].short} on ${DAYS[b.d]} (due ${DAYS[P[b.p].due]})`).join(', ')}` }
      : { st: 'ok', t: 'Every block is before its deadline' });
    const placed = (p) => s.blocks.filter((b) => b.p === p).length;
    const short = Object.keys(P).filter((p) => placed(p) < P[p].effort);
    const total = Object.keys(P).reduce((a, p) => a + Math.min(placed(p), P[p].effort), 0);
    const need = Object.values(P).reduce((a, p) => a + p.effort, 0);
    out.push(short.length ? { st: 'bad', t: `Short: ${short.map((p) => `${P[p].short} ${placed(p)}/${P[p].effort}h`).join(', ')}` }
      : { st: 'ok', t: `${total}/${need} hours placed` });
    Object.keys(P).filter((p) => placed(p) > P[p].effort).forEach((p) => out.push({ st: 'warn', t: `${P[p].short}: ${placed(p)}h placed, only ${P[p].effort}h needed` }));
    return { out, bad, problems: out.filter((c) => c.st === 'bad').length };
  };

  const cellHtml = (s, bad, d, h) => {
    const k = key(d, h);
    if (BUSY[k] && !s.blocks.some((b) => key(b.d, b.h) === k)) return `<div class="busy" data-d="${d}" data-h="${h}">${BUSY[k]}</div>`;
    const blocks = s.blocks.filter((b) => key(b.d, b.h) === k)
      .map((b) => `<div class="b ${b.p}" draggable="${s.mode === 'move'}" data-id="${b.id}">${b.pin ? '📌' : ''}${P[b.p].short}<button class="rm" data-rm="${b.id}" title="Remove">✕</button></div>`).join('');
    const cls = [BUSY[k] ? 'busy' : s.free.has(k) ? 'cellfree' : 'off', bad.has(k) ? 'over' : ''].join(' ');
    return `<div class="${cls}" data-d="${d}" data-h="${h}">${blocks}</div>`;
  };

  const renderPlan = () => {
    const { out, bad, problems } = planChecks(plan);
    const grid = $('#weekgrid');
    grid.dataset.mode = plan.mode;
    grid.innerHTML = ['<div class="wh"></div>', ...DAYS.map((d) => `<div class="wh">${d}</div>`),
      ...HOURS.flatMap((h) => [`<div class="wh">${String(h).padStart(2, '0')}</div>`, ...DAYS.map((_, d) => cellHtml(plan, bad, d, h))])].join('');
    $('#checks').innerHTML = out.map((c) => `<li class="${c.st}">${esc(c.t)}</li>`).join('');
    const pins = plan.blocks.filter((b) => b.pin).length;
    $('#pin-note').textContent = pins ? `${pins} block(s) pinned by your edits. "Regenerate around my edits" keeps them where they are.` : 'No manual edits yet.';
    $('#pursuit-rows').innerHTML = Object.entries(P).map(([id, p]) => {
      const n = plan.blocks.filter((b) => b.p === id).length;
      return `<tr><td><span class="b ${id}" style="display:inline-flex">${esc(p.title)}</span></td><td>${p.goal}</td><td>${p.effort}h</td><td>${DAYS[p.due]}</td><td class="${n < p.effort ? 'tag bad' : ''}">${n}h</td></tr>`;
    }).join('');
    $('#add-bar').hidden = plan.mode !== 'add';
    $('#free-bar').hidden = plan.mode !== 'free';
    $('#accept').textContent = problems === 0 ? `Add ${plan.blocks.length} blocks to planner`
      : plan.armed ? `Click again to add anyway (${problems} rule warnings)` : `Add anyway (${problems} rule warnings)…`;
    $('#accept').className = problems === 0 || plan.armed ? 'btn accent' : 'btn';
  };

  $('#add-p').innerHTML = Object.entries(P).map(([id, p]) => `<option value="${id}">${esc(p.title)}</option>`).join('');
  $('#mode').addEventListener('click', (e) => { const m = e.target.dataset.m; if (m) { plan = { ...plan, mode: m }; renderPlan(); } });
  $('#cap').addEventListener('change', (e) => setPlan({ ...plan, cap: Number(e.target.value) || 3 }));
  const grid = $('#weekgrid');
  grid.addEventListener('dragstart', (e) => { const b = e.target.closest('.b'); if (b) e.dataTransfer.setData('text/plain', b.dataset.id); });
  grid.addEventListener('dragover', (e) => { const c = e.target.closest('[data-d]'); if (c) { e.preventDefault(); $$('.drop', grid).forEach((x) => x.classList.remove('drop')); c.classList.add('drop'); } });
  grid.addEventListener('drop', (e) => {
    e.preventDefault();
    const c = e.target.closest('[data-d]');
    const id = e.dataTransfer.getData('text/plain');
    if (!c || !id) return;
    const d = Number(c.dataset.d); const h = Number(c.dataset.h);
    setPlan({ ...plan, blocks: plan.blocks.map((b) => (b.id === id ? { ...b, d, h, pin: true } : b)) });
  });
  grid.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm && plan.mode === 'add') return setPlan({ ...plan, blocks: plan.blocks.filter((b) => b.id !== rm.dataset.rm) });
    const c = e.target.closest('[data-d]');
    if (!c || c.querySelector('.b') || c.classList.contains('busy')) return;
    const k = key(c.dataset.d, c.dataset.h);
    if (plan.mode === 'add') return setPlan({ ...plan, blocks: [...plan.blocks, { id: `u${Date.now()}`, p: $('#add-p').value, d: Number(c.dataset.d), h: Number(c.dataset.h), pin: true }] });
    if (plan.mode === 'free') setPlan({ ...plan, free: new Set(plan.free.has(k) ? [...plan.free].filter((x) => x !== k) : [...plan.free, k]) });
  });
  $('#undo').addEventListener('click', () => { if (planUndo.length) { plan = planUndo.pop(); renderPlan(); } });
  $('#accept').addEventListener('click', () => {
    const { problems } = planChecks(plan);
    if (problems && !plan.armed) { plan = { ...plan, armed: true }; return renderPlan(); }
    $('#accept').textContent = `Added ${plan.blocks.length} blocks · Undo`;
  });

  // Greedy re-plan around pins: a stand-in for "LLM + validator + greedy fallback".
  const regenerate = (s) => {
    const kept = s.blocks.filter((b) => b.pin);
    const taken = new Set(kept.map((b) => key(b.d, b.h)));
    const perDay = DAYS.map((_, d) => kept.filter((b) => b.d === d).length);
    const order = Object.keys(P).sort((a, b) => P[a].due - P[b].due);
    const placeOne = (acc, p, d) => {
      const h = HOURS.find((x) => acc.free.has(key(d, x)) && !BUSY[key(d, x)] && !acc.taken.has(key(d, x)));
      if (h === undefined || acc.perDay[d] >= s.cap) return acc;
      return { ...acc, taken: new Set([...acc.taken, key(d, h)]), perDay: acc.perDay.map((n, i) => (i === d ? n + 1 : n)), blocks: [...acc.blocks, { id: `g${acc.blocks.length}`, p, d, h, pin: false }] };
    };
    const fillPursuit = (acc, p) => {
      const need = P[p].effort - acc.blocks.filter((b) => b.p === p).length;
      const days = Array.from({ length: P[p].due + 1 }, (_, d) => d);
      return Array.from({ length: Math.max(need, 0) }).reduce((a, _, i) => {
        const before = a.blocks.length;
        const tryDays = [...days.slice(i % days.length), ...days.slice(0, i % days.length)];
        return tryDays.reduce((x, d) => (x.blocks.length > before ? x : placeOne(x, p, d)), a);
      }, acc);
    };
    return order.reduce(fillPursuit, { free: s.free, taken, perDay, blocks: kept }).blocks;
  };
  $('#regen').addEventListener('click', () => {
    const kept = plan.blocks.filter((b) => b.pin).length;
    setPlan({ ...plan, blocks: regenerate(plan) });
    $('#plan-src').textContent = `regenerated · kept ${kept} pinned block(s) · prototype uses greedy`;
  });

  // ---------- GOALS: roadmap → month / week / day ----------
  const ROADMAP = `# 2027 H1 roadmap

## Goal 1: LLM evaluation engineer by end of June (~10h/week)
- Dec: finish DDIA ch.1-3 and Karpathy makemore 1-2, SQL window functions
- Jan: build an eval harness for a small RAG app (baseline, 30 test cases, graders, LLM judge)
- Feb: error analysis + judge calibration, write up findings
- Mar: publish the repo + blog post
- Apr-Jun: interview prep, 2 mock interviews a month, applications

## Goal 2: 半程马拉松 on 12 Apr 2027 (~4h/week)
- 3 runs/week, long run +1 km every week from 8 km
- Peak 18 km in March, then taper`;
  $('#roadmap').value = ROADMAP;

  const MONTHS = { '2026-12': ['Dec', 3], '2027-01': ['Jan', 4], '2027-02': ['Feb', 4], '2027-03': ['Mar', 4], '2027-04': ['Apr', 4], '2027-05': ['May', 4], '2027-06': ['Jun', 4] };
  const CAP_WEEK = 21;
  const SEED_GOALS = [
    { id: 'g1', title: 'LLM evaluation engineer', short: 'LLM evals', start: '2026-12', target: '2027-06', targetLabel: '30 Jun 2027', budget: 10, done: 4, expected: 6 },
    { id: 'g2', title: 'Half marathon', short: 'Half marathon', start: '2026-12', target: '2027-04', targetLabel: '12 Apr 2027', budget: 4, done: 3, expected: 2.5, partial: { '2027-04': 2 } },
  ];
  const ms = (goalId, month, title, effort) => ({ id: `${goalId}-${month}`, goalId, month, title, effort, pin: false });
  const SEED_MS = [
    ms('g1', '2026-12', 'Foundations: DDIA ch.1–3, makemore 1–2, SQL', 16), ms('g1', '2027-01', 'Eval harness for a small RAG app', 52),
    ms('g1', '2027-02', 'Error analysis + LLM-judge calibration', 36), ms('g1', '2027-03', 'Publish repo + write-up', 30),
    ms('g1', '2027-04', 'Interview prep: 2 mock interviews', 24), ms('g1', '2027-05', 'Applications + 2 more mocks', 20), ms('g1', '2027-06', 'Buffer / offers', 10),
    ms('g2', '2026-12', 'Base: 3 runs/week, long run 8 km', 10), ms('g2', '2027-01', 'Long run to 12 km', 16), ms('g2', '2027-02', 'Long run to 16 km', 16),
    ms('g2', '2027-03', 'Peak 18 km, then taper', 14), ms('g2', '2027-04', 'Race week (12 Apr)', 6),
  ];
  const WEEKS = [['W51', 'Dec 14', '2026-12'], ['W52', 'Dec 21', '2026-12'], ['W53', 'Dec 28', '2026-12'], ['W01', 'Jan 4', '2027-01'], ['W02', 'Jan 11', '2027-01'], ['W03', 'Jan 18', '2027-01'], ['W04', 'Jan 25', '2027-01']];

  let rm = { goals: SEED_GOALS, ms: SEED_MS, weekPins: {}, zoom: 'month' };
  const rmUndo = [];
  const setRm = (next) => { rmUndo.push(rm); rm = next; renderGoals(); };
  const weeksFor = (g, month) => g.partial?.[month] ?? MONTHS[month]?.[1] ?? 4;
  const goalOf = (id) => rm.goals.find((g) => g.id === id);
  const weekTarget = (g, [wk, , month]) => rm.weekPins[`${g.id}-${wk}`] ?? Math.round((rm.ms.find((m) => m.goalId === g.id && m.month === month)?.effort ?? 0) / weeksFor(g, month));

  const validateRoadmap = (s) => {
    const out = [];
    const over = new Set();
    s.ms.forEach((m) => {
      const g = s.goals.find((x) => x.id === m.goalId);
      if (!MONTHS[m.month] || m.month < g.start || m.month > g.target) { over.add(m.id); out.push({ st: 'bad', t: `${g.short} · ${m.month}: outside the goal's dates (${g.start} → ${g.target})` }); return; }
      const cap = g.budget * weeksFor(g, m.month);
      if (m.effort > cap) { over.add(m.id); out.push({ st: 'bad', t: `${g.short} · ${MONTHS[m.month][0]}: ${m.effort}h needs ${(m.effort / weeksFor(g, m.month)).toFixed(1)}h/week, budget is ${g.budget}h/week (over by ${m.effort - cap}h). Fix: move work to the next month, cut scope, or raise the budget.` }); }
    });
    const monthTotals = Object.keys(MONTHS).map((k) => [k, s.ms.filter((m) => m.month === k).reduce((a, m) => a + m.effort, 0), CAP_WEEK * MONTHS[k][1]]);
    const full = monthTotals.filter(([, t, c]) => t > c);
    const busiest = monthTotals.reduce((a, b) => (b[1] / b[2] > a[1] / a[2] ? b : a));
    out.push(full.length ? { st: 'bad', t: `Over your free time: ${full.map(([k, t, c]) => `${MONTHS[k][0]} ${t}h of ${c}h`).join(', ')}` }
      : { st: 'ok', t: `Every month fits your free time (busiest: ${MONTHS[busiest[0]][0]}, ${busiest[1]}h of ${busiest[2]}h)` });
    s.goals.forEach((g) => {
      const months = s.ms.filter((m) => m.goalId === g.id).map((m) => m.month);
      if (new Set(months).size !== months.length) out.push({ st: 'bad', t: `${g.short}: two milestones in the same month` });
    });
    if (!out.some((c) => c.st === 'bad' && !c.t.startsWith('Over'))) out.unshift({ st: 'ok', t: 'Every milestone is within its goal\'s dates and weekly budget' });
    out.push({ st: 'ok', t: 'Every roadmap line maps to a milestone or pursuit (12/12, nothing invented)' });
    return { out, over, problems: out.filter((c) => c.st === 'bad').length };
  };

  const monthView = (s, over) => s.goals.map((g) => {
    const rows = s.ms.filter((m) => m.goalId === g.id).sort((a, b) => a.month.localeCompare(b.month)).map((m) => {
      const w = weeksFor(g, m.month);
      return `<tr class="${m.pin ? 'pinned' : ''} ${over.has(m.id) ? 'over' : ''}"><td><input class="cellin" style="width:92px" data-ms="${m.id}" data-f="month" value="${m.month}"></td>
        <td><input class="cellin" data-ms="${m.id}" data-f="title" value="${esc(m.title)}"></td>
        <td><input class="cellin num" type="number" data-ms="${m.id}" data-f="effort" value="${m.effort}"></td>
        <td>${(m.effort / w).toFixed(1)}h/wk <span class="muted">of ${g.budget}</span></td><td>${over.has(m.id) ? '<span class="tag bad">over</span>' : '<span class="tag ok">fits</span>'}</td>
        <td><button class="x" data-delms="${m.id}" title="Remove">✕</button></td></tr>`;
    }).join('');
    return `<tr class="goalhead"><td colspan="2">${esc(g.title)} <span class="muted">→ ${g.targetLabel}</span></td><td colspan="3">budget <input class="cellin num" type="number" data-g="${g.id}" data-f="budget" value="${g.budget}"> h/week</td><td></td></tr>${rows}
      <tr><td colspan="6"><button class="btn small" data-addms="${g.id}">+ Add month</button></td></tr>`;
  }).join('');

  const weekView = (s) => {
    const head = `<tr><th>Week</th>${s.goals.map((g) => `<th>${esc(g.short)} h</th>`).join('')}<th>Other pursuits</th><th>Total / free</th><th></th></tr>`;
    const rows = WEEKS.map((w) => {
      const hs = s.goals.map((g) => [g, weekTarget(g, w)]);
      const other = w[0] === 'W51' ? 5 : 0;
      const total = hs.reduce((a, [, h]) => a + h, other);
      const bad = hs.filter(([g, h]) => h > g.budget).map(([g]) => g.short);
      const msg = total > CAP_WEEK ? `<span class="tag bad">over free time</span>` : bad.length ? `<span class="tag bad">${esc(bad.join(', '))} over budget</span>` : '<span class="tag ok">fits</span>';
      return `<tr class="${bad.length || total > CAP_WEEK ? 'over' : ''}"><td><b>${w[0]}</b> <span class="muted">${w[1]}</span></td>${hs.map(([g, h]) => `<td class="${s.weekPins[`${g.id}-${w[0]}`] !== undefined ? 'pinned' : ''}"><input class="cellin num" type="number" data-wk="${g.id}-${w[0]}" value="${h}"></td>`).join('')}
        <td class="muted">${other ? 'SQL 5h' : '—'}</td><td>${total}h / ${CAP_WEEK}h</td><td>${msg}</td></tr>`;
    }).join('');
    return `<thead>${head}</thead><tbody>${rows}</tbody><tfoot><tr><td colspan="6" class="muted">Weekly targets are shown for the current and next month (rolling horizon). Later months stay at month level until they get closer. Week values come from the month effort unless you type over them (📌).</td></tr></tfoot>`;
  };

  const dayView = () => {
    const rows = DAYS.map((d, i) => {
      const bl = plan.blocks.filter((b) => b.d === i).sort((a, b) => a.h - b.h);
      return `<tr><td><b>${d}</b></td><td>${bl.map((b) => `<span class="b ${b.p}" style="display:inline-flex;margin:1px">${b.h}:00 ${P[b.p].short}</span>`).join(' ') || '<span class="muted">—</span>'}</td><td class="muted">${[0, 2, 4].includes(i) ? 'Run 18:00 (Half marathon)' : ''}</td></tr>`;
    }).join('');
    return `<thead><tr><th>Day</th><th>Blocks</th><th>Habits</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="3"><button class="btn small" data-goto="plan">Edit these on the Plan tab →</button> <span class="muted">Only the next 7 days are placed as hour blocks. The Sunday check-in plans the following week.</span></td></tr></tfoot>`;
  };

  const pace = (g) => (g.done >= 0.9 * g.expected ? ['on track', 'ok'] : [`behind ${g.expected - g.done}h`, 'bad']);
  const burnup = (g, s) => {
    const keys = Object.keys(MONTHS).filter((k) => k >= g.start && k <= g.target);
    const cum = keys.reduce((a, k) => [...a, (a.at(-1) ?? 0) + (s.ms.find((m) => m.goalId === g.id && m.month === k)?.effort ?? 0)], []);
    const max = Math.max(cum.at(-1) ?? 0, 1);
    const x = (i) => 10 + (i * 280) / keys.length;
    const y = (v) => 58 - (v / max) * 48;
    const planned = [`${x(0)},${y(0)}`, ...cum.map((v, i) => `${x(i + 1)},${y(v)}`)].join(' ');
    return `<svg viewBox="0 0 300 70" role="img" aria-label="Burn-up: planned vs done"><polyline points="${planned}" fill="none" stroke="var(--rule)" stroke-width="2" stroke-dasharray="4 3"/>
      <polyline points="${x(0)},${y(0)} ${x(0.18)},${y(g.done)}" fill="none" stroke="var(--growth)" stroke-width="3"/>
      ${keys.map((k, i) => `<text x="${x(i + 0.5)}" y="69" font-size="8" fill="currentColor" text-anchor="middle">${MONTHS[k][0]}</text>`).join('')}
      <text x="290" y="8" font-size="8" text-anchor="end" fill="currentColor">${max}h planned · dashed = plan, green = done</text></svg>`;
  };

  const goalCards = (s) => s.goals.map((g) => {
    const total = s.ms.filter((m) => m.goalId === g.id).reduce((a, m) => a + m.effort, 0);
    const [label, cls] = pace(g);
    return `<div class="panel goal-card"><div class="row"><h2 class="sec">${esc(g.title)}</h2><span class="spacer"></span><span class="tag ${cls}">${label}</span></div>
      <div class="nums"><span>This week: <b>${g.done}h</b> done / ${g.expected}h expected</span><span>Overall: ${g.done} / ${total}h</span><span>Target ${g.targetLabel}</span></div>
      <div class="bar"><i style="width:${Math.min(100, (g.done / Math.max(total, 1)) * 100)}%"></i></div>${burnup(g, s)}</div>`;
  }).join('');

  const renderGoals = () => {
    const { out, over } = validateRoadmap(rm);
    $('#goal-cards').innerHTML = goalCards(rm);
    $$('#zoom button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.z === rm.zoom)));
    const head = '<thead><tr><th>Month</th><th>Milestone</th><th>Effort h</th><th>Pace</th><th></th><th></th></tr></thead>';
    $('#tree').innerHTML = `<table>${rm.zoom === 'month' ? `${head}<tbody>${monthView(rm, over)}</tbody>` : rm.zoom === 'week' ? weekView(rm) : dayView()}</table>`;
    $('#roadmap-checks').innerHTML = out.map((c) => `<li class="${c.st}">${esc(c.t)}</li>`).join('');
    $('#format-preview').textContent = JSON.stringify(exportPlan(), null, 2).slice(0, 1800) + '\n  …';
    renderOverview();
  };

  $('#zoom').addEventListener('click', (e) => { const z = e.target.dataset.z; if (z) { rm = { ...rm, zoom: z }; renderGoals(); } });
  $('#tree').addEventListener('change', (e) => {
    const t = e.target;
    const val = (f) => (f === 'effort' || f === 'budget' ? Number(t.value) : t.value);
    if (t.dataset.ms) setRm({ ...rm, ms: rm.ms.map((m) => (m.id === t.dataset.ms ? { ...m, [t.dataset.f]: val(t.dataset.f), pin: true } : m)) });
    if (t.dataset.g) setRm({ ...rm, goals: rm.goals.map((g) => (g.id === t.dataset.g ? { ...g, budget: val('budget') } : g)) });
    if (t.dataset.wk) setRm({ ...rm, weekPins: { ...rm.weekPins, [t.dataset.wk]: Number(t.value) } });
  });
  $('#tree').addEventListener('click', (e) => {
    const del = e.target.closest('[data-delms]');
    if (del) return setRm({ ...rm, ms: rm.ms.filter((m) => m.id !== del.dataset.delms) });
    const add = e.target.closest('[data-addms]');
    if (!add) return;
    const g = goalOf(add.dataset.addms);
    const used = rm.ms.filter((m) => m.goalId === g.id).map((m) => m.month);
    const month = Object.keys(MONTHS).find((k) => k >= g.start && k <= g.target && !used.includes(k)) ?? g.target;
    setRm({ ...rm, ms: [...rm.ms, { id: `${g.id}-${month}-${Date.now()}`, goalId: g.id, month, title: 'New milestone', effort: 0, pin: true }] });
  });
  $('#undo-roadmap').addEventListener('click', () => { if (rmUndo.length) { rm = rmUndo.pop(); renderGoals(); } });
  $('#breakdown').addEventListener('click', () => {
    setRm({ ...rm, goals: SEED_GOALS, ms: SEED_MS, weekPins: {} });
    $('#bd-tag').textContent = 'deepseek-flash · 7.2s · fresh breakdown (mock)';
  });
  $('#accept-roadmap').addEventListener('click', (e) => {
    const { problems } = validateRoadmap(rm);
    e.target.textContent = problems ? `Fix ${problems} check(s) first, or click again to accept anyway` : 'Accepted · goals, milestones and week targets saved · Undo';
  });

  // ---------- Export / import ----------
  const progressOf = (g) => ({ done: g.done, expected: g.expected, planned: rm.ms.filter((m) => m.goalId === g.id).reduce((a, m) => a + m.effort, 0), status: pace(g)[0] });
  const exportPlan = () => ({
    schema: 'daybook.plan/v1',
    exportedAt: new Date().toISOString(),
    app: 'daybook-prototype',
    goals: rm.goals.map(({ id, title, start, target, budget }) => ({ id, title, startMonth: start, targetMonth: target, weeklyBudgetHours: budget })),
    milestones: rm.ms.map(({ id, goalId, month, title, effort, pin }) => ({ id, goalId, month, title, effortHours: effort, pinned: pin })),
    pursuits: Object.entries(P).map(([id, p]) => ({ id, title: p.title, goalId: p.goal === 'LLM evals' ? 'g1' : null, effortHours: p.effort, deadline: `2026-12-${16 + p.due}` })),
    weekTargets: WEEKS.flatMap((w) => rm.goals.map((g) => ({ weekKey: `${w[2].slice(0, 4)}-${w[0]}`, goalId: g.id, hours: weekTarget(g, w), pinned: rm.weekPins[`${g.id}-${w[0]}`] !== undefined }))),
    blocks: plan.blocks.map((b) => ({ id: b.id, pursuitId: b.p, date: `2026-12-${16 + b.d}`, slot: b.h, hours: 1, status: 'open', pinned: b.pin })),
    progress: Object.fromEntries(rm.goals.map((g) => [g.id, progressOf(g)])),
  });
  const planReport = () => [`# Daybook progress report (${new Date().toISOString().slice(0, 10)})`, '',
    ...rm.goals.flatMap((g) => {
      const p = progressOf(g);
      return [`## ${g.title} (target ${g.targetLabel})`, `- Pace: **${p.status}** (this week ${p.done}h done / ${p.expected}h expected)`, `- Overall: ${p.done} / ${p.planned}h`,
        ...rm.ms.filter((m) => m.goalId === g.id).map((m) => `- [ ] ${m.month} ${m.title} (${m.effort}h)`), ''];
    })].join('\n');
  $('#export-json').addEventListener('click', () => download('daybook-plan.json', JSON.stringify(exportPlan(), null, 2), 'application/json'));
  $('#export-md').addEventListener('click', () => download('daybook-progress.md', planReport(), 'text/markdown'));

  const previewImport = (file, data) => {
    const titles = new Set(rm.goals.map((g) => g.title));
    const conflicts = data.goals.filter((g) => titles.has(g.title));
    $('#import-preview').innerHTML = `<div class="proposal"><p><b>${esc(file)}</b>: +${data.goals.length} goals, +${data.milestones.length} milestones, +${data.pursuits?.length ?? 0} pursuits, +${data.blocks?.length ?? 0} blocks.
      ${conflicts.length ? `${conflicts.length} title(s) already exist (${esc(conflicts.map((g) => g.title).join(', '))}) and will be imported as "… (2)".` : 'No conflicts.'}</p>
      <div class="row"><button class="btn accent" id="do-merge">Merge (can undo)</button><input id="replace-word" placeholder="type REPLACE" style="max-width:150px"><button class="btn danger" id="do-replace" disabled>Replace everything</button></div></div>`;
    const toRm = (suffix) => ({
      goals: data.goals.map((g) => ({ id: g.id + suffix, title: titles.has(g.title) && suffix ? `${g.title} (2)` : g.title, short: g.title.slice(0, 14), start: g.startMonth, target: g.targetMonth, targetLabel: g.targetMonth, budget: g.weeklyBudgetHours, done: data.progress?.[g.id]?.done ?? 0, expected: data.progress?.[g.id]?.expected ?? 0 })),
      ms: data.milestones.map((m) => ({ id: m.id + suffix, goalId: m.goalId + suffix, month: m.month, title: m.title, effort: m.effortHours, pin: m.pinned })),
    });
    $('#do-merge').onclick = () => { const add = toRm('-imp'); setRm({ ...rm, goals: [...rm.goals, ...add.goals], ms: [...rm.ms, ...add.ms] }); $('#import-preview').innerHTML = '<p class="tag ok">Merged. Use Undo under the breakdown to revert.</p>'; };
    $('#replace-word').oninput = (e) => { $('#do-replace').disabled = e.target.value !== 'REPLACE'; };
    $('#do-replace').onclick = () => { setRm({ ...rm, ...toRm(''), weekPins: {} }); $('#import-preview').innerHTML = '<p class="tag warn">Replaced. A snapshot was taken first (in the real app: data/snapshots/).</p>'; };
  };
  $('#import-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const text = await f.text();
    if (!f.name.endsWith('.json')) { $('#roadmap').value = text; $('#import-preview').innerHTML = '<p class="tag ok">Roadmap text loaded above. Click "Break it down".</p>'; return; }
    try {
      const data = JSON.parse(text);
      if (data.schema !== 'daybook.plan/v1') throw new Error(`unknown schema "${data.schema}"`);
      previewImport(f.name, data);
    } catch (err) { $('#import-preview').innerHTML = `<p class="tag bad">Can't import: ${esc(err.message)}</p>`; }
    e.target.value = '';
  });

  // ---------- TRACES ----------
  const PRICES = { 'deepseek-flash': { in: 1, cached: 0.1, out: 2 }, 'qwen3.8-flash': { in: 0.3, cached: 0.06, out: 3 } }; // CNY / 1M tokens. PLACEHOLDER, not real
  const T = (id, t, job, model, ms, inp, cached, out, reas, status, outcome, pl, extra = {}) => ({ id, t, job, model, ms, inp, cached, out, reas, status, outcome, pl, labels: [], ...extra });
  let traces = [
    T('tr_01', '07:30:02', 'brief.morning', 'deepseek-flash', 4210, 3120, 2048, 410, 120, 'ok', 'shown · numbers match data', 'pl_a'),
    T('tr_02', '09:12:03', 'schedule.propose', 'qwen3.8-flash', 29512, 2110, 0, 3578, 3102, 'ok', 'validator ✗ cap Thu 4h > 3h → repaired', 'pl_plan', { labels: ['cap-violation'] }),
    T('tr_03', '09:12:33', 'schedule.repair', 'qwen3.8-flash', 18204, 2460, 1024, 2210, 1850, 'ok', 'valid · accepted with 2 edits', 'pl_plan'),
    T('tr_04', '09:20:11', 'roadmap.breakdown', 'deepseek-flash', 7180, 1840, 0, 1260, 300, 'ok', 'Jan over budget, reported · edited by user', 'pl_rm', { labels: ['over-budget-month'] }),
    T('tr_05', '10:02:45', 'coach.chat', 'deepseek-flash', 5020, 4210, 3072, 520, 90, 'ok', 'proposal applied', 'pl_c1'),
    T('tr_06', '10:15:10', 'intake', 'deepseek-flash', 3900, 980, 0, 610, 140, 'ok', 'accepted as-is', 'pl_i'),
    T('tr_07', '13:40:00', 'coach.chat', 'qwen3.8-flash', 60000, 4380, 0, 0, 0, 'timeout', 'retried → tr_08', 'pl_c2', { labels: ['timeout'] }),
    T('tr_08', '13:41:01', 'coach.chat', 'qwen3.8-flash', 31200, 4380, 3072, 1980, 1700, 'ok', 'proposal dismissed', 'pl_c2'),
    T('tr_09', '14:02:00', 'schedule.propose', 'deepseek-flash', 5600, 2240, 1024, 4096, 400, 'json_invalid', 'finish_reason=length → greedy fallback', 'pl_plan2', { labels: ['json-truncated'] }),
    T('tr_10', '21:30:05', 'brief.evening', 'deepseek-flash', 4800, 3560, 2048, 380, 110, 'ok', 'shown · numbers match data', 'pl_b'),
  ];
  const PIPE = {
    pl_plan: [['build context', 'det', 0, 0.004], ['schedule.propose · qwen', 'llm', 0.004, 29.5], ['validate ✗ cap', 'err', 29.51, 0.003], ['schedule.repair · qwen', 'llm', 29.52, 18.2], ['validate ✓', 'det', 47.72, 0.002], ['user review → accepted, 2 edits', 'user', 47.73, 41]],
    pl_c2: [['build context', 'det', 0, 0.003], ['coach.chat · qwen (timeout)', 'err', 0.003, 60], ['coach.chat · qwen retry', 'llm', 61, 31.2], ['user → dismissed', 'user', 92.2, 6]],
    pl_plan2: [['build context', 'det', 0, 0.004], ['schedule.propose · deepseek (bad JSON)', 'err', 0.004, 5.6], ['greedy fallback', 'det', 5.61, 0.002], ['user → accepted', 'user', 5.62, 20]],
  };
  const cost = (r) => { const p = PRICES[r.model]; return ((r.inp - r.cached) * p.in + r.cached * p.cached + r.out * p.out) / 1e6; };
  const yuan = (n) => `¥${n.toFixed(4)}`;
  const pct = (arr, q) => { const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  let sel = 'tr_02';
  const filters = () => ({ job: $('#f-job').value, model: $('#f-model').value, status: $('#f-status').value });
  const visible = () => { const f = filters(); return traces.filter((r) => (!f.job || r.job === f.job) && (!f.model || r.model === f.model) && (!f.status || r.status === f.status)); };
  const opts = (id, label, vals) => { $(id).innerHTML = `<option value="">${label}</option>${[...new Set(vals)].map((v) => `<option>${v}</option>`).join('')}`; };
  opts('#f-job', 'All jobs', traces.map((r) => r.job)); opts('#f-model', 'All models', traces.map((r) => r.model)); opts('#f-status', 'All statuses', traces.map((r) => r.status));

  const renderTraces = () => {
    const rows = visible();
    const total = rows.reduce((a, r) => a + cost(r), 0);
    const failed = rows.filter((r) => r.status !== 'ok').length;
    const labelled = rows.filter((r) => r.labels.length).length;
    const lat = rows.map((r) => r.ms);
    $('#tr-kpis').innerHTML = [['LLM calls today', rows.length, `${fmtN(rows.reduce((a, r) => a + r.inp + r.out, 0))} tokens`],
      ['Cost today', yuan(total), 'placeholder prices, not real'], ['Latency p50 / p95', `${(pct(lat, 0.5) / 1000).toFixed(1)}s / ${(pct(lat, 0.95) / 1000).toFixed(1)}s`, 'end-to-end per call'],
      ['Failed / labelled', `${failed} / ${labelled}`, `${rows.length ? Math.round((failed / rows.length) * 100) : 0}% failed calls`]]
      .map(([a, b, c]) => `<div class="panel"><small class="muted">${a}</small><div class="kpi">${b}</div><small class="muted">${c}</small></div>`).join('');
    $('#tr-rows').innerHTML = rows.map((r) => `<tr data-tr="${r.id}" class="${r.id === sel ? 'sel' : ''}"><td>${r.t}</td><td>${r.job}</td><td>${r.model}</td><td>${(r.ms / 1000).toFixed(1)}s</td>
      <td>${fmtN(r.inp)} / ${fmtN(r.cached)} / ${fmtN(r.out)} <span class="muted">(${fmtN(r.reas)})</span></td><td>${yuan(cost(r))}</td>
      <td><span class="tag ${r.status === 'ok' ? 'ok' : 'bad'}">${r.status}</span></td><td>${esc(r.outcome)}${r.labels.map((l) => ` <span class="chip">${esc(l)}</span>`).join('')}</td></tr>`).join('');
    const groups = rows.reduce((m, r) => ({ ...m, [`${r.job}|${r.model}`]: [...(m[`${r.job}|${r.model}`] ?? []), r] }), {});
    $('#tr-agg').innerHTML = Object.entries(groups).map(([k, rs]) => { const [job, model] = k.split('|'); return `<tr><td>${job}</td><td>${model}</td><td>${rs.length}</td><td>${(pct(rs.map((r) => r.ms), 0.5) / 1000).toFixed(1)}s</td><td>${yuan(rs.reduce((a, r) => a + cost(r), 0))}</td><td>${rs.filter((r) => r.status !== 'ok').length} / ${rs.filter((r) => r.labels.length).length}</td></tr>`; }).join('');
    renderDetail();
    renderOverview();
  };

  const waterfall = (r) => {
    const spans = PIPE[r.pl] ?? [['build context', 'det', 0, 0.003], [`${r.job} · ${r.model}`, r.status === 'ok' ? 'llm' : 'err', 0.003, r.ms / 1000]];
    const end = Math.max(...spans.map(([, , s, d]) => s + d));
    return `<div class="wf">${spans.map(([n, k, s, d]) => `<span>${esc(n)}</span><div class="track"><div class="seg-bar ${k === 'llm' ? '' : k}" style="left:${(s / end) * 100}%;width:${(d / end) * 100}%"></div></div><span>${d < 1 ? `${Math.round(d * 1000)}ms` : `${d.toFixed(1)}s`}</span>`).join('')}</div>`;
  };

  const renderDetail = () => {
    const r = traces.find((x) => x.id === sel);
    if (!r) { $('#tr-detail').innerHTML = '<p class="muted">Select a call.</p>'; return; }
    const p = PRICES[r.model];
    const allLabels = traces.flatMap((x) => x.labels).reduce((m, l) => ({ ...m, [l]: (m[l] ?? 0) + 1 }), {});
    $('#tr-detail').innerHTML = `<div class="row"><h2 class="sec">${r.job}</h2><span class="tag">${r.model}</span><span class="tag ${r.status === 'ok' ? 'ok' : 'bad'}">${r.status}</span><span class="spacer"></span><code>${r.id}</code></div>
      <dl class="kv"><dt>Pipeline</dt><dd>${r.pl}</dd><dt>Prompt</dt><dd>${r.job.split('.')[0]}@3 · sha256:ab12…</dd><dt>Params</dt><dd>temperature 0.2 · json_object${r.model.startsWith('qwen') ? ' · thinking on' : ''}</dd>
      <dt>Timing</dt><dd>ttfb ${(r.ms * 0.05 / 1000).toFixed(1)}s · total ${(r.ms / 1000).toFixed(1)}s</dd><dt>Outcome</dt><dd>${esc(r.outcome)}</dd></dl>
      <b>Where the time went</b>${waterfall(r)}
      <b>Usage and cost</b> <small class="muted">(as reported by the provider; placeholder prices)</small>
      <table><tbody><tr><td>Input, uncached</td><td>${fmtN(r.inp - r.cached)}</td><td>× ¥${p.in}/M</td><td>${yuan(((r.inp - r.cached) * p.in) / 1e6)}</td></tr>
      <tr><td>Input, cached</td><td>${fmtN(r.cached)}</td><td>× ¥${p.cached}/M</td><td>${yuan((r.cached * p.cached) / 1e6)}</td></tr>
      <tr><td>Output (incl. ${fmtN(r.reas)} reasoning)</td><td>${fmtN(r.out)}</td><td>× ¥${p.out}/M</td><td>${yuan((r.out * p.out) / 1e6)}</td></tr>
      <tr><td><b>Total</b></td><td></td><td></td><td><b>${yuan(cost(r))}</b></td></tr></tbody></table>
      <details><summary>Request messages</summary><pre>[system] You are a scheduling assistant. Return JSON {"blocks":[{"pursuitId","date","slot","hours"}],"shortfall":[…]}. Hard rules: …
[user] {"today":"2026-12-16","pursuits":[{"id":"p1","title":"DDIA ch.1–3","effortHours":6,"deadline":"2026-12-22"},…],"free":{…},"busy":[…],"pins":[…],"dailyCap":3}</pre></details>
      <details ${r.status !== 'ok' || r.labels.length ? 'open' : ''}><summary>Response and checks</summary><pre>${r.status === 'timeout' ? '(no response: aborted after 60s)' : r.status === 'json_invalid' ? '{"blocks":[{"pursuitId":"p1","date":"2026-12-16","slot":21,"hours":1},{"pursuitId":"p3","date":"2026-12-17","sl  ← cut off (finish_reason=length)' : '{"blocks":[… 15 blocks …],"shortfall":[]}'}
${r.job.startsWith('schedule') ? `validator: ${r.labels.includes('cap-violation') ? '1 violation → cap: 2026-12-17 has 4h > 3h' : r.status === 'ok' ? '0 violations' : 'not run (no valid JSON)'}` : ''}</pre></details>
      <b>Failure labels</b> <small class="muted">(open coding: free text, counted below)</small>
      <div class="chips">${r.labels.map((l) => `<span class="chip">${esc(l)}</span>`).join('')}<input id="lbl" class="cellin" style="max-width:180px" placeholder="add label + Enter" list="lbls"><datalist id="lbls">${Object.keys(allLabels).map((l) => `<option>${esc(l)}</option>`).join('')}</datalist></div>
      <small class="muted">All labels: ${Object.entries(allLabels).map(([l, n]) => `${esc(l)} ×${n}`).join(' · ') || 'none'}</small>
      <div class="row"><button class="btn small" id="promote">Promote to eval case</button><button class="btn small" id="copy-trace">Copy as JSON</button></div>`;
    $('#lbl').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.target.value.trim()) return;
      traces = traces.map((x) => (x.id === r.id ? { ...x, labels: [...new Set([...x.labels, e.target.value.trim()])] } : x));
      renderTraces();
    });
    $('#promote').addEventListener('click', (e) => { e.target.textContent = `Saved evals/cases/from-traces/${r.id}.json (input only, gold added separately)`; });
  };
  $('#tr-rows').addEventListener('click', (e) => { const tr = e.target.closest('[data-tr]'); if (tr) { sel = tr.dataset.tr; renderTraces(); } });
  ['#f-job', '#f-model', '#f-status'].forEach((s) => $(s).addEventListener('change', renderTraces));
  $('#tr-export').addEventListener('click', () => download('traces.jsonl', visible().map((r) => JSON.stringify({ ...r, cost: { currency: 'CNY', amount: cost(r), priceVersion: 'placeholder' } })).join('\n'), 'application/x-ndjson'));

  // ---------- OVERVIEW ----------
  const renderOverview = () => {
    $('#ov-goals').innerHTML = rm.goals.map((g) => { const p = progressOf(g); const [label, cls] = pace(g); return `<tr><td>${esc(g.title)}</td><td><div class="bar"><i style="width:${(p.done / Math.max(p.planned, 1)) * 100}%"></i></div>${p.done}/${p.planned}h</td><td>${g.targetLabel}</td><td class="tag ${cls}">${label}</td></tr>`; }).join('');
    $('#ov-cost').textContent = yuan(traces.reduce((a, r) => a + cost(r), 0));
  };

  // ---------- boot + deep links (#goals-week, #plan-edit, #traces …) ----------
  renderPlan();
  renderGoals();
  renderTraces();
  const deep = location.hash.slice(1);
  const [screen, variant] = deep.split('-');
  if (screen) show(screen);
  if (screen === 'goals' && variant) { rm = { ...rm, zoom: variant }; renderGoals(); }
  if (screen === 'plan' && variant === 'edit') {
    plan = { ...plan, blocks: plan.blocks.map((b) => (b.id === 'b0' ? { ...b, d: 0, h: 20, pin: true } : b)) };
    renderPlan();
  }
  if (screen === 'plan' && variant === 'free') { plan = { ...plan, mode: 'free' }; renderPlan(); }
})();
