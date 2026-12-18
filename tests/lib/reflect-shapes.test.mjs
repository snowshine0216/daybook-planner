import test from 'node:test';
import assert from 'node:assert/strict';
import { docError } from '../../server/collections.mjs';
import { exportPlan } from '../../js/lib/plan-io.js';
import { planReport } from '../../js/lib/plan-report.js';
import { buildCoachPrompt } from '../../js/lib/coach.js';
import { buildCoachContext } from '../../js/lib/context.js';
import { buildScheduleInput } from '../../js/lib/plan-flow.js';
import { buildScheduleMessages, buildRepairMessages } from '../../js/lib/schedule-prompt.js';
import { briefFacts } from '../../js/lib/brief-facts.js';
import { buildBriefMessages } from '../../js/lib/brief-prompt.js';
import { completionError, reviewReflectError } from '../../js/lib/reflect-shapes.js';

const MARKER = 'PRIVATE-REFLECT-MARKER-9f2a1c';
const LEGACY_REVIEW = { id: 'day-2026-12-18', kind: 'day', start: '2026-12-18', end: '2026-12-18', wins: 'w', blockers: 'b', focus: 'f' };

const richReview = () => ({
  ...LEGACY_REVIEW,
  deep: { linkedTaskId: 'i1', event: '评审讨论', assumption: '以为要细节', nextAction: '下次先问目标' },
  grid: { cells: [{ id: 'c1', title: '每日小记', prompt: '天气', text: '晴朗' }] },
  experiment: { text: '先问目标', sourceDate: '2026-12-18', dueDate: '2026-12-19', sourceMode: 'deep' },
  followup: { sourceDate: '2026-12-17', dueDate: '2026-12-18', actionText: '先听完再答', outcome: 'tried', note: '很有效' },
  retro: { goalVsActual: '达到预期', nextMethod: '下周继续' },
});

const privacyState = () => ({
  today: '2026-12-18',
  goals: [{ id: 'g1', kind: 'outcome', title: 'PUBLIC-GOAL', startDate: '2026-12-01', targetDate: '2026-12-31', weeklyBudgetHours: 5 }],
  milestones: [],
  pursuits: [{ id: 'p1', goalId: 'g1', title: 'PUBLIC-PURSUIT', kind: 'project', effortHours: 10, minSession: 1, maxSession: 2, prerequisites: [], deadline: '2026-12-31', status: 'active' }],
  weekTargets: [],
  items: [{
    id: 'i1', pursuitId: 'p1', title: 'PUBLIC-TASK', date: '2026-12-18', slot: 9, hours: 1, status: 'done', category: 'work',
    completion: { accomplished: `${MARKER}-done`, unfinished: `${MARKER}-left`, updatedAt: '2026-12-18T10:00:00Z' },
  }],
  notes: [{ id: 'n1', date: '2026-12-18', kind: 'thought', text: 'PUBLIC-NOTE-OPTIN' }],
  settings: [{ id: 'reflect-grid-template', cells: Array.from({ length: 9 }, (_, i) => ({ id: `c${i + 1}`, title: `${MARKER}-tpl-t${i}`, prompt: `${MARKER}-tpl-p${i}` })) }],
  reviews: [{
    ...LEGACY_REVIEW, wins: 'PUBLIC-WIN',
    deep: { promiseCheck: `${MARKER}-prom`, event: `${MARKER}-deep`, assumption: `${MARKER}-assume`, nextAction: `${MARKER}-next`, facts: `${MARKER}-facts`, feelings: `${MARKER}-feel`, gap: `${MARKER}-gap`, revisedAssumption: `${MARKER}-rev` },
    grid: { cells: [{ id: 'c1', title: `${MARKER}-label`, prompt: `${MARKER}-prompt`, text: `${MARKER}-cell` }] },
    experiment: { text: `${MARKER}-exp`, sourceDate: '2026-12-18', dueDate: '2026-12-19', sourceMode: 'deep' },
    followup: { sourceDate: '2026-12-17', dueDate: '2026-12-18', actionText: `${MARKER}-act`, outcome: 'tried', note: `${MARKER}-note` },
    retro: { goalVsActual: `${MARKER}-retro`, attribution: `${MARKER}-attr`, validAssumptions: `${MARKER}-val`, falsifiedAssumptions: `${MARKER}-fal`, nextMethod: `${MARKER}-meth` },
  }],
  availability: [],
});

test('R1/V2: item.completion accepts valid shapes and rejects malformed values without partial write', () => {
  assert.equal(completionError(undefined), null);
  assert.equal(completionError(null), null);
  assert.equal(completionError({ accomplished: '完成对比分析', unfinished: '未确认指标', updatedAt: '2026-12-18T10:00:00Z' }), null);
  for (const bad of ['plain', [], { accomplished: 123 }, { unfinished: {} }, { accomplished: 'x'.repeat(10001) }]) {
    assert.ok(completionError(bad));
  }
  const baseItem = { id: 'i1', title: 'Prep', date: '2026-12-18', slot: 9, hours: 1 };
  assert.equal(docError({ ...baseItem, completion: { accomplished: 'Done', unfinished: '' } }, 'i1', 'items'), null);
  assert.ok(docError({ ...baseItem, completion: { accomplished: 42 } }, 'i1', 'items'));
});

test('R1/V2: reviews collection validates reflect sections, dates, outcomes and rejects malformed nested values', () => {
  assert.equal(docError(LEGACY_REVIEW, LEGACY_REVIEW.id, 'reviews'), null);
  const rich = richReview();
  assert.equal(docError(rich, rich.id, 'reviews'), null);
  assert.equal(reviewReflectError(rich), null);
  const bads = [
    { deep: 'bad' }, { deep: { event: 99 } }, { grid: { cells: 'nope' } },
    { experiment: { text: 'x', sourceDate: '2026-99-99', dueDate: '2026-12-19', sourceMode: 'deep' } },
    { followup: { sourceDate: '2026-12-17', dueDate: '2026-12-18', actionText: 'x', outcome: 'invented' } },
    { retro: { validAssumptions: [] } },
  ];
  for (const patch of bads) assert.ok(docError({ ...LEGACY_REVIEW, ...patch }, LEGACY_REVIEW.id, 'reviews'));
});

test('R1/V7: private completion and reflection markers never leak into plan JSON, Markdown report, or AI contexts', () => {
  const [state, re] = [privacyState(), new RegExp(MARKER)];
  const pace = { today: '2026-12-18', nowHour: 12, availability: { byDay: {} }, overrides: {}, dailyCapHours: 3 };
  const exported = JSON.stringify(exportPlan(state, '2026-12-18T12:00:00Z'));
  const md = planReport(state, '2026-12-18T12:00:00Z');
  const legacyPrompt = buildCoachPrompt({ label: '2026-12-18', stats: { planned: 1, done: 1, rate: 1, movedOut: 0, reasons: {} }, items: state.items, notes: state.notes, review: state.reviews[0] });
  const coachOff = JSON.stringify(buildCoachContext(state, pace, { notesOptIn: false }));
  const coachOn = JSON.stringify(buildCoachContext(state, pace, { notesOptIn: true }));
  assert.match(exported, /PUBLIC-TASK/);
  assert.match(md, /PUBLIC-GOAL/);
  assert.match(legacyPrompt, /PUBLIC-WIN/);
  assert.doesNotMatch(coachOff, /PUBLIC-NOTE-OPTIN/);
  assert.match(coachOn, /PUBLIC-NOTE-OPTIN/);
  for (const out of [exported, md, legacyPrompt, coachOff, coachOn]) assert.doesNotMatch(out, re);
});

test('R1/V7: scheduler, repair, and all three brief payloads receive public controls and zero private markers', () => {
  const [state, re] = [privacyState(), new RegExp(MARKER)];
  const pace = { today: '2026-12-18', nowHour: 8, availability: { byDay: {} }, overrides: {}, dailyCapHours: 3 };
  const schedIn = buildScheduleInput({ today: '2026-12-18', nowHour: 8, pursuits: state.pursuits, items: state.items });
  const schedMsg = JSON.stringify(buildScheduleMessages(schedIn));
  const repairMsg = JSON.stringify(buildRepairMessages(schedIn, { blocks: [] }, [{ message: 'overlap' }]));
  const briefs = ['morning', 'evening', 'weekly'].map((k) => JSON.stringify(buildBriefMessages(k, briefFacts(k, state, pace, []))));
  assert.match(schedMsg, /PUBLIC-TASK/);
  assert.match(repairMsg, /PUBLIC-TASK/);
  for (const b of briefs) { assert.match(b, /PUBLIC-GOAL/); assert.doesNotMatch(b, re); }
  assert.doesNotMatch(schedMsg, re);
  assert.doesNotMatch(repairMsg, re);
});
