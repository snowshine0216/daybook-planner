// Brief prompt (T14): messages, parse, and the checks on the written text (numbers, titles, open-called-done, length).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIEF_VERSION, WORD_LIMIT, buildBriefMessages, parseBrief, checkBrief, repairMessage } from '../../js/lib/brief-prompt.js';

const FACTS = { kind: 'morning', date: '2026-12-16', today: [{ title: 'Draft intro', time: '19:00–21:00', hours: 2, status: 'open', goal: 'Thesis' }, { title: 'Standup', time: '08:00', hours: 1, status: 'done' }],
  top: ['Draft intro'], overdue: { count: 1, titles: ['Old report'] }, inbox: 4, goals: [{ title: 'Thesis', status: 'behind', pace: 'behind 2h', doneHours: 3, expectedHours: 5.4 }] };

test('messages: versioned system rules, the facts as JSON, nothing else', () => {
  assert.match(BRIEF_VERSION, /^brief@\d+$/);
  const [sys, user] = buildBriefMessages('morning', FACTS);
  assert.equal(sys.role, 'system');
  assert.match(sys.content, /morning brief/);
  assert.match(sys.content, /Every number you write must appear in the facts/);
  assert.match(sys.content, new RegExp(`at most ${WORD_LIMIT} words`, 'i'));
  assert.match(sys.content, /\{"text"/);
  assert.equal(user.role, 'user');
  assert.deepEqual(JSON.parse(user.content.slice(user.content.indexOf('{'))), FACTS);
});

test('parse: {text} trimmed; anything else is not a brief', () => {
  assert.deepEqual(parseBrief({ text: '  Hi.  ' }), { ok: true, text: 'Hi.' });
  assert.equal(parseBrief({ text: '' }).ok, false);
  assert.equal(parseBrief({ reply: 'x' }).ok, false);
  assert.equal(parseBrief(null).ok, false);
});

test('a faithful brief passes: numbers, times and quoted titles all come from the facts', () => {
  const text = '"Thesis" is behind 2h: 3h done of 5.4h expected. Start "Draft intro" at 19:00. "Old report" is overdue and 4 tasks wait in the inbox.';
  assert.deepEqual(checkBrief(text, FACTS), []);
});

test('a number that is not in the facts is named', () => {
  assert.deepEqual(checkBrief('You are behind 7h on "Thesis".', FACTS), ['the number 7 is not in your data']);
});

test('a quoted title that does not exist is named; curly quotes count too', () => {
  assert.deepEqual(checkBrief('Start with “Write report”.', FACTS), ['“Write report” is not a task, pursuit or goal']);
});

test('an open task called done is named', () => {
  assert.deepEqual(checkBrief('Good work: "Draft intro" is done.', FACTS), ['“Draft intro” is still open but the text calls it done']);
  assert.deepEqual(checkBrief('"Standup" is done.', FACTS), []);
  assert.deepEqual(checkBrief('Then “Draft intro,” which is done.', FACTS), ['“Draft intro” is still open but the text calls it done']);
});

test('over the word limit is named', () => {
  assert.deepEqual(checkBrief(Array.from({ length: WORD_LIMIT + 1 }, () => 'word').join(' '), FACTS), [`${WORD_LIMIT + 1} words (the limit is ${WORD_LIMIT})`]);
});

test('repair message lists the problems and asks for the JSON again', () => {
  const m = repairMessage(['the number 7 is not in your data']);
  assert.equal(m.role, 'user');
  assert.match(m.content, /the number 7 is not in your data/);
  assert.match(m.content, /\{"text"/);
});

// Live T14 smoke (verification/runs/20261216T021016Z/T14-live): both models put punctuation inside the quotes and quoted the pace.
test('punctuation inside the quotes and a quoted fact (the pace) are not unknown titles', () => {
  assert.deepEqual(checkBrief('Start with “Draft intro,” then “Old report.” “Thesis” is “behind 2h”.', FACTS), []);
  assert.deepEqual(checkBrief('Then “Write report.”', FACTS), ['“Write report” is not a task, pursuit or goal']);
});

// T14 grade M1: done claims are found per clause (verb before or after the title), for every open task the facts name
// (today, open, overdue, deferred), and a negation or a clause about another task is not blamed on the open one.
const LIVE = {
  morning: { kind: 'morning', today: [{ title: 'Standup', time: '09:00', hours: 1, status: 'done' }, { title: 'Groceries', time: '18:00', hours: 1, status: 'open' },
    { title: 'Outline chapter 2', time: '19:00', hours: 1, status: 'open' }], top: ['Groceries', 'Outline chapter 2'], overdue: { count: 1, titles: ['Old report'] }, inbox: 0,
  goals: [{ title: 'Finish the thesis', status: 'behind', pace: 'behind 2h', doneHours: 3, expectedHours: 4.9 }] },
  evening: { kind: 'evening', done: [{ title: 'Standup', hours: 1 }], doneHours: 1, open: [{ title: 'Groceries', time: '18:00', hours: 1, status: 'open' }],
    deferred: [{ title: 'Old report', reason: 'too tired' }], notesToday: 1, goals: [] },
};
test('M1: an open task called done is caught whatever the word order; faithful contrasts and negations pass', () => {
  const bad = [['Today you completed "Groceries".', LIVE.evening], ['Nice work: you already finished "Outline chapter 2".', LIVE.morning],
    ['"Old report" is done, nice.', LIVE.morning], ['You also wrapped up "Old report" — it is done.', LIVE.evening]];
  bad.forEach(([text, facts]) => assert.equal(checkBrief(text, facts).filter((p) => /still open/.test(p)).length, 1, text));
  const good = [['"Groceries" is still open, while "Standup" is done.', LIVE.evening], ['"Outline chapter 2" is not done yet, so start at 19:00.', LIVE.morning],
    ['You completed "Standup".', LIVE.evening]];
  good.forEach(([text, facts]) => assert.deepEqual(checkBrief(text, facts), [], text));
});

// T14 grade M2: digits inside dates, the ISO week and quoted titles are not quantities; a date or time must be one in the facts.
const WEEKLY = { kind: 'weekly', week: '2026-W51', goals: [{ title: 'Finish the thesis', status: 'behind', pace: 'behind 4h', doneHoursThisWeek: 1, targetHoursThisWeek: 3, targetHoursNextWeek: 4 }],
  nextWeek: { blocks: 2, hours: 4, plan: [{ title: 'Outline chapter 2', date: '2026-12-21', time: '19:00–21:00', hours: 2 }] } };
test('M2: numbers that only appear inside dates, times or the week key are flagged', () => {
  assert.deepEqual(checkBrief('"Finish the thesis" is behind 12h; you have done 16 hours.', { ...LIVE.morning, date: '2026-12-16' }),
    ['the number 12 is not in your data', 'the number 16 is not in your data']);
  assert.deepEqual(checkBrief('Next week asks for 21 hours.', WEEKLY), ['the number 21 is not in your data']);
  assert.deepEqual(checkBrief('You did 51 hours this week.', WEEKLY), ['the number 51 is not in your data']);
});
test('M2: dates and times from the facts may be quoted whole; others are flagged; a title\'s own digits are fine', () => {
  assert.deepEqual(checkBrief('Work on "Outline chapter 2" on 2026-12-21 from 19:00–21:00: 2 blocks, 4h.', WEEKLY), []);
  assert.deepEqual(checkBrief('Then 2026-12-23 at 07:00.', WEEKLY), ['the date 2026-12-23 is not in your data', 'the time 07:00 is not in your data']);
});

test('M1: a full stop inside the quotes does not hide a done claim', () => {
  assert.deepEqual(checkBrief('You finished “Groceries.”', LIVE.evening), ['“Groceries” is still open but the text calls it done']);
});

// T14 re-grade D3: a done claim is (A) a past-tense verb followed by a list of titles, or (B) titles followed by is/are … done;
// negations and conditions (once / after / when / if …) are not claims, and "get X done" / "with X done" are not either.
const EVE = { kind: 'evening', done: [{ title: 'Standup', hours: 1 }, { title: 'Call the dentist', hours: 1 }], doneHours: 2,
  open: [{ title: 'Groceries', time: '18:00', hours: 1, status: 'open' }, { title: 'Outline chapter 2', time: '19:00', hours: 1, status: 'open' }], deferred: [], notesToday: 0, goals: [] };
const flagged = (text, facts) => checkBrief(text, facts).filter((p) => /still open/.test(p)).map((p) => p.match(/“(.+?)”/)[1]);
test('D3: lists, a second clause without a comma, and the colon form are read as claims about exactly the titles they name', () => {
  assert.deepEqual(flagged('Today you finished "Standup", "Call the dentist", and "Groceries".', EVE), ['Groceries']);
  assert.deepEqual(flagged('You finished "Groceries" and still have "Outline chapter 2" at 19:00.', EVE), ['Groceries']);
  assert.deepEqual(flagged('You completed "Groceries" and "Outline chapter 2" is pending.', EVE), ['Groceries']);
  assert.deepEqual(flagged('You completed "Groceries"; "Outline chapter 2" is next.', EVE), ['Groceries']);
  assert.deepEqual(flagged('Done today: "Standup" and "Groceries".', EVE), ['Groceries']);
  assert.deepEqual(flagged('"Standup" and "Groceries" are both done.', EVE), ['Groceries']);
  assert.deepEqual(flagged("You haven't finished \"Groceries\" yet, but \"Standup\" is done.", EVE), []);
});
test('D3: imperatives, conditions and "with X done" are not claims', () => {
  const m = LIVE.morning;
  ['Get "Groceries" done at 18:00.', 'Once "Groceries" is done, start "Outline chapter 2" at 19:00.', 'With "Standup" done, "Groceries" comes next at 18:00.',
    '"Standup" is done and "Groceries" comes at 18:00.', 'Finish "Old report" today.', 'Try to get "Old report" done today.', 'After "Standup" is done, start with "Groceries".',
    'Once you have finished "Groceries", start "Outline chapter 2".'].forEach((text) => assert.deepEqual(checkBrief(text, m), [], text));
});

// T14 third grade D9: a time phrase before the claim is not a condition (only a clause that ends in a comma before the main
// clause is); "got X done", more verbs, and a bare `"X" done` at the start of a sentence are claims; "to be done: …" and
// questions are not.
test('D9: claims after a time phrase, "got X done", more verbs and bare "X done" are caught', () => {
  ['After lunch you finished "Groceries".', 'Before noon, you completed "Groceries" and "Standup".', 'When it mattered you wrapped up "Groceries".',
    'You got "Groceries" done this afternoon.', 'You crossed off "Groceries".', 'You took care of "Groceries".', 'You handled "Groceries" early.',
    '"Standup" and "Groceries" done today.', 'Groceries first? No: "Groceries" — done.'].forEach((text) => assert.deepEqual(flagged(text, EVE), ['Groceries'], text));
});
test('D9: "to be done: …", "still to get done: …" and questions are not claims', () => {
  ['To be done today: "Groceries" and "Outline chapter 2".', 'Still to get done: "Groceries" at 18:00.', 'What is left to be done: "Groceries".',
    'Have you finished "Groceries" yet?', 'Did "Groceries" get done?', 'Once you have finished "Groceries", start "Outline chapter 2".']
    .forEach((text) => assert.deepEqual(flagged(text, EVE), [], text));
});

// T15 grade D1 / D2 / D4: Chinese quote marks, Chinese length, titles named without quotes, Chinese done claims.
const titleIssues = (text) => checkBrief(text, FACTS).filter((p) => /is not a task/.test(p));
const doneIssues = (text) => checkBrief(text, FACTS).filter((p) => /calls it done/.test(p));

test('T15 D1: titles in 「」 or 『』 are checked like titles in double quotes; 《》 inside a quoted title is part of it', () => {
  assert.deepEqual(titleIssues('目标「完成论文」落后。'), ['“完成论文” is not a task, pursuit or goal']);
  assert.deepEqual(titleIssues('「写引言」和『开会』。').length, 2);
  assert.deepEqual(titleIssues('「Thesis」落后，先做『Draft intro』。'), []);
  const book = { ...FACTS, today: [{ title: '读《思考，快与慢》', time: '20:00', hours: 1, status: 'open' }] };
  assert.deepEqual(checkBrief('"读《思考，快与慢》"仍开放，安排在20:00。', book), []); // live run e03, both models
});

test('T15 D2: Chinese characters count toward the length (two characters = one word)', () => {
  const long = '今天先把论文的引言写好再去休息一下'.repeat(15); // 255 characters
  assert.match(checkBrief(long, FACTS).at(-1), /^128 words \(the limit is 120\)$/);
  assert.deepEqual(checkBrief('今天先把论文的引言写好再去休息一下'.repeat(13), FACTS), []);
  assert.deepEqual(checkBrief(`${'word '.repeat(100)}${'好'.repeat(40)}`, FACTS), []);
});

test('T15 D4: an open task called done without quotes is caught; a done task, a negation or a plan is not', () => {
  assert.deepEqual(doneIssues('You already finished Draft intro and Standup.'), ['“Draft intro” is still open but the text calls it done']);
  assert.equal(doneIssues('Draft intro is done.').length, 1);
  assert.deepEqual([doneIssues('You have not finished Draft intro yet.'), doneIssues('Start with Draft intro at 19:00.'), doneIssues('Once Draft intro is done, rest.')], [[], [], []]);
});

test('T15 D4: Chinese done claims are caught; not yet, once-done and done tasks are not', () => {
  ['「Draft intro」已经完成了。', '『Draft intro』也做完了。', '你已完成「Draft intro」。', 'Draft intro 和 Old report 都搞定了。']
    .forEach((t) => assert.ok(doneIssues(t).some((p) => p.includes('Draft intro')), t));
  ['「Draft intro」还没做完。', '完成「Draft intro」后再休息。', '「Draft intro」完成后再休息。', '「Standup」已经完成了。']
    .forEach((t) => assert.deepEqual(doneIssues(t), [], t));
});

// T15 re-grade N1 / N4: plans and clause lists in Chinese are not done claims; a made-up 《》 name is not a title.
test('T15 N1: a Chinese plan (把 … 完成, 要 … 做完) or a list ended by a comma is not a done claim', () => {
  const evening = { ...FACTS, today: [{ title: '晨跑', hours: 1, status: 'done' }, { title: '读《思考，快与慢》', hours: 1, status: 'open' }, { title: '买菜', hours: 1, status: 'open' }] };
  ['今天完成了晨跑，读《思考，快与慢》留到明天。', '今天争取把「买菜」完成。', '今天要把买菜做完。']
    .forEach((t) => assert.deepEqual(checkBrief(t, evening).filter((p) => /calls it done/.test(p)), [], t));
  assert.equal(checkBrief('今天把「买菜」做完了。', evening).filter((p) => /calls it done/.test(p)).length, 1);
});

test('T15 N4: a name in 《》 must be part of a known title', () => {
  const book = { ...FACTS, today: [{ title: '读《思考，快与慢》', time: '20:00', hours: 1, status: 'open' }] };
  assert.deepEqual(checkBrief('今晚读《思考，快与慢》。', book), []);
  assert.deepEqual(titleIssues('目标《完成论文》落后。'), ['“完成论文” is not a task, pursuit or goal']);
});

// T15 focused re-grade R1 / R2: a Chinese condition is not a claim; a sentence ending on the verb is one.
test('T15 R1/R2: 等/如果 … 完成了，… is a condition; 「X」完成。 and X 搞定！ are claims; 都完成 X (a plan) is not', () => {
  const book = { ...FACTS, today: [{ title: '读《思考，快与慢》', hours: 1, status: 'open' }, { title: '买菜', hours: 1, status: 'open' }] };
  const claims = (t) => checkBrief(t, book).filter((p) => /calls it done/.test(p)).length;
  ['等「读《思考，快与慢》」读完了，再整理照片。', '如果「买菜」完成了，就早点休息。', '今天争取都完成「买菜」。'].forEach((t) => assert.equal(claims(t), 0, t));
  ['「读《思考，快与慢》」完成。', '「买菜」都完成。', '读《思考，快与慢》搞定！'].forEach((t) => assert.equal(claims(t), 1, t));
});
