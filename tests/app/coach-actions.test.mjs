// Coach actions (T12) on a fake store and gateway: nothing is written until Apply; apply writes the ops and records undo;
// undo restores; a bad proposal never gets applied; outcomes go back to the trace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoachActions, currentChat } from '../../js/app/coach-actions.js';

const TODAY = '2026-12-16';
const item = (id, slot) => ({ id, title: `task ${id}`, date: TODAY, slot, hours: 1, category: 'work', notes: '', status: 'open', doneAt: null, defers: [], createdAt: 'c', updatedAt: 'c' });

const OK = (json, id = 'tr_1') => ({ ok: true, id, traceId: 'pl_1', ms: 5, json });
// results: one gateway result per call, in order (the last one repeats).
const harness = (results) => {
  const box = { state: { today: TODAY, nowHour: 8, items: [item('a', 9), item('b', 14)], notes: [{ id: 'n', text: 'SECRET', date: TODAY }], goals: [], pursuits: [],
    milestones: [], weekTargets: [], availability: [], chats: [], coach: null }, calls: [], outcomes: [], toasts: [] };
  const colls = (name, f) => { box.state = { ...box.state, [name]: f(box.state[name]) }; };
  const queue = [...results];
  let n = 0;
  const deps = {
    getState: () => box.state,
    setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (name, doc) => { if (name === 'items' && doc.id === box.failOn && doc.slot !== 14) return false; colls(name, (l) => [...l.filter((d) => d.id !== doc.id), doc]); return true; },
    remove: async (name, id) => { colls(name, (l) => l.filter((d) => d.id !== id)); return true; },
    toast: (m) => box.toasts.push(m), makeId: (p) => `${p}-${++n}`, now: () => `T${n}`,
    llm: { call: async (job, body) => { box.calls.push({ job, body }); return queue.length > 1 ? queue.shift() : queue[0]; },
      outcome: async (id, o) => { box.outcomes.push([id, o]); return true; } },
  };
  return { box, coach: createCoachActions(deps) };
};
const turnOf = (box) => currentChat(box.state).turns.at(-1);

test('send: one coach.chat call with the context; reply + checked proposal stored in the chat; items untouched until Apply', async () => {
  const { box, coach } = harness([OK({ reply: 'Move a to 10?', proposal: { summary: 'later start', ops: [{ op: 'move', id: 'a', date: TODAY, slot: 10 }] } })]);
  await coach.send('push my morning task', 'deepseek-flash');
  assert.deepEqual(box.calls.map((c) => [c.job, c.body.promptVersion, c.body.json]), [['coach.chat', 'coach@3', true]]);
  assert.ok(!JSON.stringify(box.calls[0].body.messages).includes('SECRET'), 'D4: notes not sent by default');
  const chat = currentChat(box.state);
  assert.deepEqual(chat.turns.map((t) => t.role), ['user', 'coach']);
  assert.deepEqual([turnOf(box).proposal.status, turnOf(box).callId], ['proposed', 'tr_1']);
  assert.equal(box.state.items.find((i) => i.id === 'a').slot, 9);
  assert.deepEqual(box.outcomes[0], ['tr_1', { validator: { ok: true, errors: [], ops: 1 } }]);
});

test('apply writes the change and records undo; undo restores the old task; outcomes applied then undone', async () => {
  const { box, coach } = harness([OK({ reply: 'ok', proposal: { summary: 's', ops: [{ op: 'move', id: 'a', date: TODAY, slot: 10 }, { op: 'add', title: 'Walk', date: TODAY, slot: 18, hours: 1 }] } })]);
  await coach.send('plan', 'deepseek-flash');
  const chatId = currentChat(box.state).id;
  await coach.apply(chatId, turnOf(box).id);
  assert.equal(box.state.items.find((i) => i.id === 'a').slot, 10);
  assert.equal(box.state.items.length, 3);
  assert.equal(turnOf(box).proposal.status, 'applied');
  await coach.undo(chatId, turnOf(box).id);
  assert.deepEqual(box.state.items.map((i) => [i.id, i.slot]).toSorted(), [['a', 9], ['b', 14]]);
  assert.equal(turnOf(box).proposal.status, 'undone');
  assert.deepEqual(box.outcomes.slice(1).map(([, o]) => o.user.action), ['applied', 'undone']);
});

test('a proposal with delete is stored as invalid and can never be applied', async () => {
  const { box, coach } = harness([OK({ reply: 'Clean up?', proposal: { summary: 'tidy', ops: [{ op: 'delete', id: 'b' }] } })]);
  await coach.send('clean my day', 'deepseek-flash');
  const t = turnOf(box);
  assert.equal(t.proposal.status, 'invalid');
  assert.match(t.proposal.errors[0], /delete is never allowed/);
  await coach.apply(currentChat(box.state).id, t.id);
  assert.equal(box.state.items.length, 2);
  assert.equal(box.outcomes[0][1].validator.ok, false);
});

test('apply re-checks against the data as it is now (a task taken in the meantime)', async () => {
  const { box, coach } = harness([OK({ reply: 'ok', proposal: { summary: 's', ops: [{ op: 'move', id: 'a', date: TODAY, slot: 15 }] } })]);
  await coach.send('plan', 'deepseek-flash');
  box.state = { ...box.state, items: [...box.state.items, item('c', 15)] };
  await coach.apply(currentChat(box.state).id, turnOf(box).id);
  assert.equal(box.state.items.find((i) => i.id === 'a').slot, 9);
  assert.match(box.toasts.at(-1), /Not applied: overlap/);
  assert.equal(turnOf(box).proposal.status, 'invalid');
});

test('a failed call shows the error and keeps the user message; New chat starts empty', async () => {
  const { box, coach } = harness([{ ok: false, status: 'timeout', error: 'timed out' }]);
  await coach.send('hello', 'qwen3.8-flash');
  assert.deepEqual([box.state.coach.status, box.state.coach.error], ['error', 'timed out']);
  assert.equal(currentChat(box.state).turns.length, 1);
  coach.newChat();
  assert.equal(currentChat(box.state), null);
});

test('live finding: a non-JSON answer (deepseek sent an empty body) gets one repair round in the same trace', async () => {
  const { box, coach } = harness([{ ok: false, status: 'json_invalid', id: 'tr_bad', traceId: 'pl_9', error: 'not JSON' }, OK({ reply: 'Here.', proposal: null }, 'tr_2')]);
  await coach.send('hi', 'deepseek-flash');
  assert.deepEqual(box.calls.map((c) => c.body.traceId ?? null), [null, 'pl_9'], 'the repair joins the first call trace');
  assert.match(box.calls[1].body.messages.at(-1).content, /not valid JSON/);
  assert.deepEqual([turnOf(box).text, turnOf(box).repaired, turnOf(box).callId], ['Here.', true, 'tr_2']);
});

test('a second non-JSON answer shows the error; other failures are not repaired', async () => {
  const bad = { ok: false, status: 'json_invalid', id: 'tr_bad', traceId: 'pl_9', error: 'not JSON' };
  const twice = harness([bad]);
  await twice.coach.send('hi', 'deepseek-flash');
  assert.deepEqual([twice.box.calls.length, twice.box.state.coach.status], [2, 'error']);
  const timeout = harness([{ ok: false, status: 'timeout', error: 'timed out' }]);
  await timeout.coach.send('hi', 'deepseek-flash');
  assert.equal(timeout.box.calls.length, 1, 'the gateway already retried a timeout');
});

test('T12 grade D1: Apply on an earlier card while a newer message is still waiting is kept when the reply lands', async () => {
  const first = OK({ reply: 'ok', proposal: { summary: 's', ops: [{ op: 'move', id: 'a', date: TODAY, slot: 10 }] } });
  let release;
  const pending = new Promise((r) => { release = r; });
  const { box, coach } = harness([first, pending]);
  await coach.send('move a', 'deepseek-flash');
  const chatId = currentChat(box.state).id;
  const cardId = turnOf(box).id;
  const waiting = coach.send('and how am I doing?', 'deepseek-flash');
  await coach.apply(chatId, cardId);
  release(OK({ reply: 'You are fine.', proposal: null }, 'tr_2'));
  await waiting;
  const chat = currentChat(box.state);
  assert.deepEqual(chat.turns.map((t) => t.role), ['user', 'coach', 'user', 'coach']);
  assert.equal(chat.turns[1].proposal.status, 'applied');
  assert.ok(chat.turns[1].proposal.undo?.length, 'the undo record survives');
  await coach.undo(chatId, cardId);
  assert.equal(box.state.items.find((i) => i.id === 'a').slot, 9);
});

test('T12 grade N2: if a save fails half-way, what was saved is rolled back and the card stays applicable', async () => {
  const { box, coach } = harness([OK({ reply: 'ok', proposal: { summary: 's', ops: [{ op: 'move', id: 'a', date: TODAY, slot: 10 }, { op: 'move', id: 'b', date: TODAY, slot: 16 }] } })]);
  await coach.send('plan', 'deepseek-flash');
  const before = box.state.items;
  box.failOn = 'b';
  await coach.apply(currentChat(box.state).id, turnOf(box).id);
  assert.deepEqual(box.state.items.map((i) => [i.id, i.slot]).toSorted(), before.map((i) => [i.id, i.slot]).toSorted());
  assert.equal(turnOf(box).proposal.status, 'proposed');
});


test('opting out keeps earlier note-derived answers out of future prompts, including repairs', async () => {
  const { box, coach } = harness([OK({ reply: 'I read SECRET' }), OK({ reply: 'ok' })]);
  box.state.notesOptIn = true;
  await coach.send('read notes', 'deepseek-flash');
  assert.match(JSON.stringify(box.calls[0].body), /SECRET/);
  box.state.notesOptIn = false;
  await coach.send('next', 'deepseek-flash');
  assert.equal(JSON.stringify(box.calls[1].body).includes('SECRET'), false);
  assert.equal(currentChat(box.state).turns.length, 4);
});
