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
