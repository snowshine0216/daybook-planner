// Coach prompt + chat docs (T12): rules and op schema in the system message, fresh planner data with each message, history as
// plain turns; replies parsed to {reply, proposal}; chats are immutable docs with turns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCoachMessages, parseCoach, COACH_VERSION, coachTurn, COACH_REPAIR } from '../../js/lib/coach-prompt.js';
import { newChat, addTurns, updateTurn, latestChat, historyOf } from '../../js/lib/chats.js';

const CONTEXT = { today: '2026-12-16', goals: [{ id: 'g1', title: 'Thesis', doneHours: 4, expectedHours: 6 }], tasks: [], notesShared: false };

test('system message: proposals only, the five ops, never delete, cite hours from the data, JSON shape', () => {
  const [sys] = buildCoachMessages({ context: CONTEXT, history: [], message: 'how am I doing on Thesis?' });
  assert.equal(COACH_VERSION, 'coach@3');
  assert.match(sys.content, /pinned[\s\S]*never move/);
  for (const op of ['add', 'move', 'schedule', 'done', 'defer']) assert.match(sys.content, new RegExp(`"op": "${op}"`));
  assert.match(sys.content, /never delete/i);
  assert.match(sys.content, /doneHours/);
  assert.match(sys.content, /"reply":[\s\S]*"proposal"/);
});

test('history comes before the new message; the new message carries the planner data as JSON', () => {
  const msgs = buildCoachMessages({ context: CONTEXT, history: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }], message: 'plan tomorrow' });
  assert.deepEqual(msgs.slice(1, 3).map((m) => m.role), ['user', 'assistant']);
  const last = JSON.parse(msgs.at(-1).content);
  assert.deepEqual([last.message, last.planner.goals[0].doneHours], ['plan tomorrow', 4]);
});

test('parseCoach: reply text required; proposal kept raw for the validator; null when absent', () => {
  assert.deepEqual(parseCoach({ reply: ' 4h of 6h. ', proposal: { summary: 's', ops: [{ op: 'done', id: 'a' }] } }),
    { ok: true, reply: '4h of 6h.', proposal: { summary: 's', ops: [{ op: 'done', id: 'a' }] } });
  assert.deepEqual(parseCoach({ reply: 'fine', proposal: null }), { ok: true, reply: 'fine', proposal: null });
  assert.deepEqual(parseCoach({ reply: 'x', proposal: { ops: [] } }).proposal, null, 'an empty proposal is no proposal');
  assert.equal(parseCoach({ proposal: null }).ok, false);
  assert.equal(parseCoach(null).ok, false);
});

test('chats: new chat, turns appended with a title from the first message, a turn updated, latest picked, history as roles', () => {
  const c0 = newChat('T0', 'chat-1');
  const c1 = addTurns(c0, [{ id: 'u1', role: 'user', text: 'How am I doing on the thesis this week, honestly?' }, { id: 'c1', role: 'coach', text: '4h of 6h', proposal: { ops: [], status: 'proposed' } }], 'T1');
  assert.equal(c0.turns.length, 0, 'not mutated');
  assert.equal(c1.title, 'How am I doing on the thesis this week, honestly?');
  const longTitle = addTurns(c0, [{ id: 'u', role: 'user', text: 'How am I doing on Thesis? Also move “Read paper” to 19:00 today please.' }], 'T');
  assert.equal(longTitle.title, 'How am I doing on Thesis? Also move “Read paper” to 19:00…');
  const c2 = updateTurn(c1, 'c1', (t) => ({ ...t, proposal: { ...t.proposal, status: 'applied' } }), 'T2');
  assert.deepEqual([c2.turns[1].proposal.status, c1.turns[1].proposal.status, c2.updatedAt], ['applied', 'proposed', 'T2']);
  assert.equal(latestChat([c0, c2, { ...c0, id: 'x', updatedAt: 'T1' }]).id, 'chat-1');
  assert.equal(latestChat([]), null);
  assert.deepEqual(historyOf(c2), [{ role: 'user', content: 'How am I doing on the thesis this week, honestly?' }, { role: 'assistant', content: '4h of 6h' }]);
  const long = addTurns(c0, Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, role: i % 2 ? 'coach' : 'user', text: `m${i}` })), 'T');
  assert.equal(historyOf(long).length, 12);
  assert.equal(historyOf(long)[0].role, 'user', 'history starts on a user turn');
});

// T15 grade D7: the app and the coach eval share one chat turn (ask; once more with COACH_REPAIR for a non-JSON answer).
test('coachTurn: one call when the answer is JSON or a call error; a non-JSON answer gets one repair in the same trace', async () => {
  const script = (answers) => { const seen = []; return { seen, call: async (job, body) => { seen.push([job, body]); return answers[seen.length - 1]; } }; };
  const body = { model: 'm', json: true, messages: [{ role: 'user', content: 'hi' }] };
  const ok = script([{ ok: true, json: { reply: 'x' }, id: 'a' }]);
  assert.deepEqual(await coachTurn(ok.call, body), { first: { ok: true, json: { reply: 'x' }, id: 'a' }, r: { ok: true, json: { reply: 'x' }, id: 'a' }, repaired: false });
  const err = script([{ ok: false, status: 'timeout', id: 'a' }]);
  assert.equal((await coachTurn(err.call, body)).repaired, false);
  const bad = script([{ ok: false, status: 'json_invalid', id: 'a', traceId: 't' }, { ok: true, json: { reply: 'y' }, id: 'b' }]);
  const t = await coachTurn(bad.call, body);
  assert.deepEqual([t.first.id, t.r.id, t.repaired], ['a', 'b', true]);
  assert.deepEqual(bad.seen.map(([job]) => job), ['coach.chat', 'coach.chat']);
  assert.deepEqual([bad.seen[1][1].messages.at(-1), bad.seen[1][1].traceId, bad.seen[1][1].parentId], [COACH_REPAIR, 't', 'a']);
  assert.equal(body.messages.length, 1, 'the body is not changed');
});
