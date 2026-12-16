// Writes the eval cases from evals/specs/*.mjs and the gold lock. Run once per gold change (ask Snow first: SPEC §11):
//   node evals/make-cases.mjs [--suite intake[,breakdown]]   (default: all five)
//   node evals/make-cases.mjs --lock-only   (re-lock after reviewing a grader-code change; cases untouched)
// Only the named suites are rewritten: other suites keep their locked cases, and evals/cases/from-traces is never touched.
// Schedule gold: the exact scheduler input the app would send, and whether the rule-based scheduler places every hour.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildScheduleInput, DEFAULT_TEMPLATE } from '../js/lib/plan-flow.js';
import { greedySchedule } from '../js/lib/greedy.js';
import { roadmapCtx } from '../js/app/roadmap-actions.js';
import { lockOf } from './lib/lock.mjs';
import * as S from './specs/schedule.mjs';
import * as I from './specs/intake.mjs';
import * as B from './specs/breakdown.mjs';
import * as M from './specs/summary.mjs';
import * as C from './specs/coach.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const CASES = join(ROOT, 'evals/cases');

const schedule = (s) => {
  const input = buildScheduleInput({ today: S.TODAY, pursuits: s.pursuits, items: s.items ?? [], template: s.template ?? DEFAULT_TEMPLATE, pins: s.pins ?? [], days: s.days ?? 7 });
  const short = greedySchedule(input).unscheduled.reduce((a, u) => a + u.hours, 0);
  return { id: s.id, suite: 'schedule', tags: s.tags, input, expect: { feasible: short === 0, greedyShortHours: short } };
};
const intake = (s) => ({ id: s.id, suite: 'intake', tags: [], input: { text: s.text, today: I.TODAY }, expect: s.expect });
const ctx = roadmapCtx({ today: B.TODAY, availability: [], planCap: 3 });
const breakdown = (s) => ({ id: s.id, suite: 'breakdown', tags: s.infeasible ? ['infeasible'] : [], input: { text: s.text, ctx },
  expect: { goals: s.goals, lines: s.lines, infeasible: s.infeasible } });

// Summary (T15): the dataset as the app holds it, with its clock, and the scheduler context; gold = stats counted by hand.
const withClock = (data, today, nowHour) => ({ ...data, today, nowHour });
const summary = (s) => {
  const data = withClock(s.data, s.today, s.nowHour);
  return { id: s.id, suite: 'summary', tags: [s.kind], input: { kind: s.kind, data, ctx: roadmapCtx({ ...data, planCap: 3 }) }, expect: { stats: s.stats } };
};
// Coach (T15): one planner, one message, no history; gold = what the answer must (not) do.
const coachData = withClock(C.DATA, C.TODAY, C.NOW_HOUR);
const coach = (s) => ({ id: s.id, suite: 'coach', tags: [], input: { data: coachData, ctx: roadmapCtx({ ...coachData, planCap: 3 }), history: [], message: s.message }, expect: s.expect });

const write = (suite, cases) => {
  rmSync(join(CASES, suite), { recursive: true, force: true });
  mkdirSync(join(CASES, suite), { recursive: true });
  cases.forEach((c) => writeFileSync(join(CASES, suite, `${c.id}.json`), `${JSON.stringify(c, null, 2)}\n`));
  return cases.length;
};

const BUILD = { schedule: () => S.SPECS.map(schedule), intake: () => I.SPECS.map(intake), breakdown: () => B.SPECS.map(breakdown),
  summary: () => M.SPECS.map(summary), coach: () => C.SPECS.map(coach) };
const arg = process.argv.indexOf('--suite');
const suites = process.argv.includes('--lock-only') ? [] : arg > 0 ? process.argv[arg + 1].split(',') : Object.keys(BUILD);
const n = suites.map((s) => `${s} ${write(s, BUILD[s]())}`);
writeFileSync(join(ROOT, 'evals/gold.lock'), `${JSON.stringify(lockOf(ROOT, CASES), null, 2)}\n`);
console.log(`wrote ${n.join(', ')} cases and evals/gold.lock`);
