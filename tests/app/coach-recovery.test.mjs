import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoachActions, currentChat } from '../../js/app/coach-actions.js';
import { OK, harness, turnOf } from './coach-harness.mjs';

test('concurrent Apply fixes one set of added ids and Undo removes all of it', async () => {
  const { box, coach } = harness([OK({ reply: 'ok', proposal: { ops: [{ op: 'add', title: 'Walk', date: null, slot: null, hours: 1 }] } })]);
  await coach.send('add Walk', 'deepseek-flash');
  const chat = currentChat(box.state), turn = turnOf(box);
  await Promise.all([coach.apply(chat.id, turn.id), coach.apply(chat.id, turn.id)]);
  assert.equal(box.state.items.filter((i) => i.title === 'Walk').length, 1);
  await coach.undo(chat.id, turn.id);
  assert.equal(box.state.items.filter((i) => i.title === 'Walk').length, 0);
});

test('failed Undo keeps recovery and allows retry; failed claim never writes tasks', async () => {
  const { box, coach } = harness([OK({ reply: 'ok', proposal: { ops: [{ op: 'add', title: 'Walk', date: null, slot: null, hours: 1 }] } })]);
  await coach.send('add Walk', 'deepseek-flash');
  const chat = currentChat(box.state), turn = turnOf(box);
  box.failChat = true;
  await coach.apply(chat.id, turn.id);
  assert.equal(box.state.items.length, 2);
  box.failChat = false;
  await coach.apply(chat.id, turn.id);
  box.failRemove = true;
  await coach.undo(chat.id, turn.id);
  assert.equal(turnOf(box).proposal.status, 'undoing');
  assert.notEqual(box.toasts.at(-1), 'Undone.');
  box.failRemove = false;
  await coach.undo(chat.id, turn.id);
  assert.equal(turnOf(box).proposal.status, 'undone');
  assert.equal(box.state.items.length, 2);
});

test('failed final chat save resumes the same ids and preserves a later edit', async () => {
  const { box, coach } = harness([OK({ reply: 'ok', proposal: { ops: [{ op: 'add', title: 'Walk', date: null, slot: null, hours: 1 }] } })]);
  await coach.send('add Walk', 'deepseek-flash');
  const { id } = currentChat(box.state), turn = turnOf(box).id, put = box.deps.put;
  box.deps.put = async (name, doc) => { const result = await put(name, doc); if (name === 'items') box.failChat = true; return result; };
  await coach.apply(id, turn);
  assert.equal(turnOf(box).proposal.status, 'applying');
  const walk = box.state.items.find((i) => i.title === 'Walk');
  box.state.items = box.state.items.map((i) => i.id === walk.id ? { ...i, title: 'Edited walk' } : i);
  box.failChat = false;
  await coach.apply(id, turn);
  assert.equal(turnOf(box).proposal.status, 'applied');
  assert.equal(box.state.items.filter((i) => i.id === walk.id).length, 1);
  assert.equal(box.state.items.find((i) => i.id === walk.id).title, 'Edited walk');
});

test('stale second tab cannot apply the proposal after the first claim', async () => {
  const { box, coach } = harness([OK({ reply: 'ok', proposal: { ops: [{ op: 'add', title: 'Walk', date: null, slot: null, hours: 1 }] } })]);
  await coach.send('add Walk', 'deepseek-flash');
  const { id } = currentChat(box.state), turn = turnOf(box).id;
  let stale = structuredClone(box.state);
  const second = createCoachActions({ ...box.deps, getState: () => stale,
    setState: (p) => { stale = { ...stale, ...(typeof p === 'function' ? p(stale) : p) }; },
    putIf: async (...args) => { const saved = await box.deps.putIf(...args); stale = { ...stale, chats: box.state.chats }; return saved; } });
  await Promise.all([coach.apply(id, turn), second.apply(id, turn)]);
  assert.equal(box.state.items.filter((i) => i.title === 'Walk').length, 1);
  await coach.undo(id, turn);
  assert.equal(box.state.items.filter((i) => i.title === 'Walk').length, 0);
});

test('late reply never recreates a deleted chat and a failed initial save makes no LLM call', async () => {
  let release;
  const pending = new Promise((r) => { release = r; });
  const { box, coach } = harness([pending]);
  const sending = coach.send('hello', 'deepseek-flash');
  await new Promise((r) => setImmediate(r));
  assert.equal(box.state.chats.length, 1);
  box.state.chats = [];
  release(OK({ reply: 'hello' }));
  await sending;
  assert.equal(box.state.chats.length, 0);
  box.failChat = true;
  await coach.send('try another', 'deepseek-flash');
  assert.equal(box.calls.length, 1);
});

test('failed final Undo mark retains undoing until its chat save succeeds', async () => {
  const { box, coach } = harness([OK({ reply: 'ok', proposal: { ops: [{ op: 'add', title: 'Walk', date: null, slot: null, hours: 1 }] } })]);
  await coach.send('add Walk', 'deepseek-flash');
  const { id } = currentChat(box.state), turn = turnOf(box).id;
  await coach.apply(id, turn);
  const remove = box.deps.remove;
  box.deps.remove = async (...args) => { const result = await remove(...args); box.failChat = true; return result; };
  await coach.undo(id, turn);
  assert.equal(turnOf(box).proposal.status, 'undoing');
  assert.notEqual(box.toasts.at(-1), 'Undone.');
  box.failChat = false;
  box.deps.remove = remove;
  await coach.undo(id, turn);
  assert.equal(turnOf(box).proposal.status, 'undone');
});

test('a held browser lock blocks both Apply and Undo without changing recovery state', async () => {
  const { box, coach } = harness([OK({ reply: 'ok', proposal: { ops: [{ op: 'add', title: 'Walk', date: null, slot: null, hours: 1 }] } })]);
  await coach.send('add Walk', 'deepseek-flash');
  const { id } = currentChat(box.state), turn = turnOf(box).id, lock = box.deps.withProposalLock;
  box.deps.withProposalLock = async () => false;
  await coach.apply(id, turn);
  assert.equal(box.state.items.length, 2);
  assert.equal(turnOf(box).proposal.status, 'proposed');
  assert.match(box.toasts.at(-1), /changing in another window/);
  box.deps.withProposalLock = lock;
  await coach.apply(id, turn);
  box.deps.withProposalLock = async () => false;
  await coach.undo(id, turn);
  assert.equal(box.state.items.length, 3);
  assert.equal(turnOf(box).proposal.status, 'applied');
});
