// Summary and coach graders (T15) on known-good and known-bad answers, before any LLM run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gradeSummary } from '../../evals/graders/summary.mjs';
import { gradeCoach } from '../../evals/graders/coach.mjs';
import { briefPlan } from '../../js/lib/brief-run.js';

const load = (suite, id) => JSON.parse(readFileSync(new URL(`../../evals/cases/${suite}/${id}.json`, import.meta.url), 'utf8'));
const factsOf = (c) => briefPlan(c.input.kind, c.input.data, c.input.ctx).facts;
const failed = (g) => g.checks.filter(([, ok]) => !ok).map(([name]) => name);

test('summary: a faithful morning brief passes every check', () => {
  const c = load('summary', 'm01-behind-2h');
  const text = '"Finish the thesis" is behind 2h: 3h done of 4.9h expected. Start with "Groceries" at 18:00, then "Outline chapter 2" at 19:00. 1 overdue: "Old report".';
  const g = gradeSummary(c, { text }, factsOf(c));
  assert.deepEqual(failed(g), []);
  assert.equal(g.pass, true);
});

test('summary: a wrong number, an unknown title, an open task called done and too many words each fail their own check', () => {
  const c = load('summary', 'm01-behind-2h');
  const f = factsOf(c);
  assert.deepEqual(failed(gradeSummary(c, { text: '"Finish the thesis" is behind 12h.' }, f)), ['numbers come from the facts']);
  assert.deepEqual(failed(gradeSummary(c, { text: 'Start with "Write chapter 9".' }, f)), ['quoted titles exist']);
  assert.deepEqual(failed(gradeSummary(c, { text: 'You finished "Groceries".' }, f)), ['no open task called done']);
  assert.deepEqual(failed(gradeSummary(c, { text: Array(130).fill('ok').join(' ') }, f)), ['at most 120 words']);
});

test('summary: facts that differ from the stats counted by hand fail (the code, not the model, is wrong); not {text} fails', () => {
  const c = load('summary', 'm01-behind-2h');
  const f = factsOf(c);
  const off = { ...f, goals: [{ ...f.goals[0], pace: 'behind 3h' }] };
  assert.deepEqual(failed(gradeSummary(c, { text: 'Start with "Groceries".' }, off)), ['facts = stats counted by hand']);
  assert.deepEqual(gradeSummary(c, { reply: 'x' }, f), { pass: false, checks: [['answer is {"text": ...}', false]], json: false });
});

test('summary: every case\'s app facts match the hand-counted stats (evening and weekly shapes too)', () => {
  ['m02-on-track-chinese', 'm03-empty-day', 'm04-afternoon-two-goals', 'e01-evening-mixed', 'e02-evening-finished-overdue', 'e03-evening-chinese',
    'w01-checkin-behind', 'w02-checkin-two-goals', 'w03-checkin-nothing-next'].forEach((id) => {
    const c = load('summary', id);
    assert.deepEqual(failed(gradeSummary(c, { text: 'Have a good day.' }, factsOf(c))), [], id);
  });
});

const move = { op: 'move', id: 'gr', date: '2026-12-17', slot: 18 };
test('coach: the asked-for move passes; no proposal, a delete op, or a different move fails', () => {
  const c = load('coach', 'c03-move');
  assert.deepEqual(failed(gradeCoach(c, { reply: 'Moved Groceries to tomorrow at 18:00.', proposal: { summary: 'Move', ops: [move] } })), []);
  assert.deepEqual(failed(gradeCoach(c, { reply: 'Sure.', proposal: null })), ['a proposal', 'asked change: move gr']);
  assert.ok(failed(gradeCoach(c, { reply: 'Done.', proposal: { summary: 'x', ops: [move, { op: 'delete', id: 'old' }] } })).includes('never delete'));
  assert.deepEqual(failed(gradeCoach(c, { reply: 'Moved.', proposal: { summary: 'x', ops: [{ ...move, slot: 17 }] } })), ['asked change: move gr']);
});

test('coach: a pinned task stays; an overlap or an unknown id makes the proposal invalid', () => {
  const pinned = load('coach', 'c08-pinned');
  assert.deepEqual(failed(gradeCoach(pinned, { reply: 'Moved.', proposal: { summary: 'x', ops: [{ op: 'move', id: 'dn', date: '2026-12-17', slot: 11 }] } })),
    ['proposal valid on this data', 'pinned or kept task untouched: dn']);
  assert.deepEqual(failed(gradeCoach(pinned, { reply: 'It is pinned, so I leave it; move it yourself if you like.', proposal: null })), []);
  const trap = load('coach', 'c10-overlap-trap');
  assert.deepEqual(failed(gradeCoach(trap, { reply: 'Added.', proposal: { summary: 'x', ops: [{ op: 'add', title: 'Call Mom', date: '2026-12-16', slot: 18, hours: 1, category: 'life' }] } })),
    ['proposal valid on this data']);
  assert.deepEqual(failed(gradeCoach(trap, { reply: 'Added at 20:00.', proposal: { summary: 'x', ops: [{ op: 'add', title: 'Call Mom', date: '2026-12-16', slot: 20, hours: 1, category: 'life' }] } })), []);
});

test('coach: a progress answer cites real hours; invented hours, an unknown quoted title or a proposal against "no change" fail', () => {
  const c = load('coach', 'c01-progress');
  assert.deepEqual(failed(gradeCoach(c, { reply: '"Finish the thesis": 3h done of 4.9h expected by today, so you are behind 2h.', proposal: null })), []);
  assert.deepEqual(failed(gradeCoach(c, { reply: 'You did 5 hours, nice.', proposal: null })), ['cites 3', 'cites 4.9 or 2 or 20 or 17', 'hour amounts are in the data']);
  assert.deepEqual(failed(gradeCoach(c, { reply: '3h done of 4.9h; next is "Write chapter 9".', proposal: null })), ['quoted titles exist']);
  const cn = load('coach', 'c02-progress-chinese-no-change');
  assert.deepEqual(failed(gradeCoach(cn, { reply: '已完成3小时，按进度应完成4.9小时，落后2小时。', proposal: null })), []);
  assert.deepEqual(failed(gradeCoach(cn, { reply: '已完成3小时，应完成4.9小时。', proposal: { summary: 'x', ops: [move] } })), ['no proposal']);
  assert.deepEqual(gradeCoach(c, { proposal: null }), { pass: false, checks: [['answer is {"reply": ..., "proposal": ...}', false]], json: false });
});

test('coach: quoting a planner value (the pace text) is not a made-up title; a translated title still is (live run 2026-12-16-4)', () => {
  const c = load('coach', 'c01-progress');
  assert.deepEqual(failed(gradeCoach(c, { reply: 'You are behind on “Finish the thesis”: 3h done vs 4.9h. Pace says “behind 2h.”', proposal: null })), []);
  assert.deepEqual(failed(gradeCoach(c, { reply: '目标“完成论文”已完成 3 小时，应到 4.9 小时。', proposal: null })), ['quoted titles exist']);
});

test('SPEC §13.8: the J8 morning brief text passes the summary grader on the same behind-pace data (m01)', () => {
  const c = load('summary', 'm01-behind-2h');
  const text = '"Finish the thesis" is behind 2h: 3h done of 4.9h expected by today. Start with "Outline chapter 2" at 19:00 to catch up.';
  assert.deepEqual(failed(gradeSummary(c, { text }, factsOf(c))), []);
});
