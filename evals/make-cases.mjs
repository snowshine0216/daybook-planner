// Writes the eval cases from evals/specs/*.mjs and the gold lock. Run once per gold change (ask Snow first: SPEC §11):
//   node evals/make-cases.mjs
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

const write = (suite, cases) => {
  mkdirSync(join(CASES, suite), { recursive: true });
  cases.forEach((c) => writeFileSync(join(CASES, suite, `${c.id}.json`), `${JSON.stringify(c, null, 2)}\n`));
  return cases.length;
};

rmSync(CASES, { recursive: true, force: true });
const n = [write('schedule', S.SPECS.map(schedule)), write('intake', I.SPECS.map(intake)), write('breakdown', B.SPECS.map(breakdown))];
writeFileSync(join(ROOT, 'evals/gold.lock'), `${JSON.stringify(lockOf(ROOT, CASES), null, 2)}\n`);
console.log(`wrote ${n.join(' + ')} cases and evals/gold.lock`);
