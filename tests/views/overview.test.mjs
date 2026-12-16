// Overview (T13): KPIs, goals with pursuits, task table with filters, notes timeline, one search.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overviewView } from '../../js/views/overview.js';

const TODAY = '2026-12-16';
const ctx = { today: TODAY, nowHour: 10, availability: { byDay: {} }, overrides: {}, dailyCapHours: 3, committed: [] };
const data = {
  goals: [{ id: 'g1', kind: 'outcome', title: 'Thesis <1>', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6 }],
  milestones: [],
  pursuits: [{ id: 'p1', goalId: 'g1', milestoneId: null, title: 'Write chapter 1', effortHours: 12, status: 'active' }],
  weekTargets: [{ weekKey: '2026-W51', pursuitId: 'p1', hours: 4 }],
  items: [
    { id: 'a', title: 'Draft intro', date: '2026-12-14', slot: 9, hours: 2, status: 'done', defers: [], pursuitId: 'p1' },
    { id: 'b', title: 'Draft <methods>', date: '2026-12-17', slot: 9, hours: 2, status: 'open', defers: [{ reason: 'tired' }, { reason: 'busy' }], pursuitId: 'p1' },
    { id: 'e', title: 'Old report', date: '2026-12-10', slot: 10, hours: 1, status: 'open', defers: [] },
    { id: 'f', title: 'Book dentist', date: null, slot: null, hours: 1, status: 'open', defers: [] },
  ],
  notes: [
    { id: 'n1', date: '2026-12-15', kind: 'learning', text: 'Outlines save rewrites', link: { type: 'goal', id: 'g1' }, createdAt: '2026-12-15T09:00:00Z' },
    { id: 'n3', date: '2026-12-16', text: 'Library is <quiet>', link: null, createdAt: '2026-12-16T08:00:00Z' },
  ],
};
const view = (filters = {}) => overviewView({ data, ctx, today: TODAY, filters: { status: 'open', goal: '', when: '', query: '', ...filters } });
const kpi = (html, name) => html.match(new RegExp(`data-kpi="${name}"[^]*?<b>([^<]*)</b>`))?.[1];
const rowIds = (html, attr) => [...html.matchAll(new RegExp(`<tr[^>]*${attr}="([^"]+)"`, 'g'))].map((m) => m[1]);

test('KPI tiles show the numbers a user can check against the data', () => {
  const html = view();
  assert.equal(kpi(html, 'week'), '1 / 2');
  assert.equal(kpi(html, 'goal-hours'), '2h');
  assert.match(html, /of 4h targeted this week/);
  assert.equal(kpi(html, 'overdue'), '1');
  assert.equal(kpi(html, 'inbox'), '1');
  assert.equal(kpi(html, 'notes'), '2');
  assert.match(html, /1 learning · 1 thought · 0 questions/);
});

test('goals table: each goal with pace and its pursuits with done / effort and scheduled hours; text escaped', () => {
  const html = view();
  assert.match(html, /<tr[^>]*data-goal-id="g1"/);
  assert.match(html, /Thesis &lt;1&gt;/);
  assert.match(html, /data-pace="(on_track|behind|at_risk)"/);
  assert.match(html, /<tr class="ov-pursuit" data-pursuit-id="p1">[^]*Write chapter 1[^]*2 \/ 12h[^]*2h scheduled/);
});

test('task table: filtered rows, a count of shown vs all, when / deferred / overdue / goal columns', () => {
  const html = view();
  assert.deepEqual(rowIds(html, 'data-item-id'), ['e', 'b', 'f']);
  assert.match(html, /id="ov-task-count">3 of 4 tasks</);
  assert.match(html, /Draft &lt;methods&gt;[^]*deferred ×2/);
  assert.match(html, /data-item-id="e"[^]*overdue/);
  assert.match(html, /data-item-id="f"[^]*Inbox/);
  assert.match(html, /data-item-id="b"[^]*Thesis &lt;1&gt; · Write chapter 1/);
});

test('filters are selects bound to state, keep their value, and narrow both tasks and notes', () => {
  const html = view({ status: 'all', goal: 'g1', when: 'week', query: 'draft' });
  for (const [id, key] of [['ov-q', 'ovQuery'], ['ov-status', 'ovStatus'], ['ov-goal', 'ovGoal'], ['ov-when', 'ovWhen']]) assert.match(html, new RegExp(`id="${id}"[^>]*data-bind="${key}"`));
  assert.match(html, /<option value="g1" selected>/);
  assert.match(html, /<option value="week" selected>/);
  assert.match(html, /id="ov-q"[^>]*value="draft"/);
  assert.deepEqual(rowIds(html, 'data-item-id'), ['a', 'b']);
  assert.match(html, /id="ov-note-count">0 of 2 notes</);
});

test('notes timeline: newest day first, kind and link shown, goal filter keeps the goal-linked learning', () => {
  const html = view();
  assert.ok(html.indexOf('Library is &lt;quiet&gt;') < html.indexOf('Outlines save rewrites'));
  assert.match(html, /data-note-id="n1"[^]*Learning[^]*Goal · Thesis &lt;1&gt;/);
  const g = view({ goal: 'g1' });
  assert.match(g, /id="ov-note-count">1 of 2 notes</);
  assert.match(g, /data-note-id="n1"/);
  assert.doesNotMatch(g, /data-note-id="n3"/);
});

test('empty store: zero KPIs and plain empty messages, no tables of nothing', () => {
  const empty = { goals: [], milestones: [], pursuits: [], weekTargets: [], items: [], notes: [] };
  const html = overviewView({ data: empty, ctx, today: TODAY, filters: {} });
  assert.equal(kpi(html, 'week'), '0 / 0');
  assert.match(html, /No goals yet/);
  assert.match(html, /No tasks match/);
  assert.match(html, /No notes match/);
});

test('pursuits with no goal show under their own "No goal" group row; notes say which filters apply to them', () => {
  const loose = { ...data, pursuits: [...data.pursuits, { id: 'p9', goalId: null, title: 'Side <project>', effortHours: 6, status: 'active' }] };
  const html = overviewView({ data: loose, ctx, today: TODAY, filters: {} });
  assert.match(html, /<tr class="ov-goal ov-loose"><td colspan="4">Pursuits with no goal<\/td><\/tr><tr class="ov-pursuit" data-pursuit-id="p9">[^]*Side &lt;project&gt;[^]*0 \/ 6h/);
  assert.match(html, /Goal and search filter the notes; status and time filter only the tasks\./);
});

test('a long notes list says it shows the first 200', () => {
  const many = Array.from({ length: 205 }, (_, k) => ({ id: `m${k}`, date: '2026-12-16', text: `n ${k}`, link: null, createdAt: `2026-12-16T00:00:${String(k % 60).padStart(2, '0')}Z` }));
  const html = overviewView({ data: { ...data, notes: many }, ctx, today: TODAY, filters: {} });
  assert.match(html, /id="ov-note-count">205 of 205 notes</);
  assert.match(html, /ov-notes[^]*Showing the first 200/);
});
