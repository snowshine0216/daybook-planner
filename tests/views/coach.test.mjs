// Coach view (T12): transcript, proposal cards by status, the form, and what the coach can see.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coachView } from '../../js/views/coach.js';

const items = [{ id: 'a', title: 'Draft <intro>', date: '2026-12-16', slot: 9 }];
const turn = (status, extra = {}) => ({ id: `t-${status}`, role: 'coach', text: 'You did 4h of 6h.', model: 'deepseek-flash', ms: 1234,
  proposal: { summary: 'Later start', ops: [{ op: 'move', id: 'a', date: '2026-12-16', slot: 10 }], errors: [], status, ...extra } });
const chat = (turns) => ({ id: 'chat-1', title: 'How am I doing', turns: [{ id: 'u', role: 'user', text: 'How am I doing <now>?' }, ...turns] });
const view = (extra = {}) => coachView({ chat: chat([turn('proposed')]), chats: [], coach: { status: 'idle' }, model: 'deepseek-flash', items, notesShared: false, ...extra });

test('transcript escapes text; a proposed change has Apply and Dismiss and names each op', () => {
  const html = view();
  assert.match(html, /How am I doing &lt;now&gt;\?/);
  assert.match(html, /data-proposal="t-proposed" data-status="proposed"/);
  assert.match(html, /Move “Draft &lt;intro&gt;” to 2026-12-16 10:00/);
  assert.match(html, /data-action="coach-apply" data-chat="chat-1" data-turn="t-proposed"/);
  assert.match(html, /data-action="coach-dismiss"/);
});

test('applied shows Undo; undone and dismissed show their state and no buttons; invalid shows why and no Apply', () => {
  const applied = view({ chat: chat([turn('applied')]) });
  assert.match(applied, /Applied/);
  assert.match(applied, /data-action="coach-undo"/);
  for (const s of ['undone', 'dismissed']) assert.doesNotMatch(view({ chat: chat([turn(s)]) }), /data-action="coach-(apply|undo)"/);
  const bad = view({ chat: chat([turn('invalid', { errors: ['delete is never allowed: …'] })]) });
  assert.match(bad, /Can’t be applied/);
  assert.match(bad, /delete is never allowed/);
  assert.doesNotMatch(bad, /coach-apply/);
});

test('form, running and error states, and the notes privacy line', () => {
  assert.match(view(), /<textarea id="coach-text"[^>]*data-keep/);
  assert.match(view(), /<select id="coach-model"[^>]*>[\s\S]*value="deepseek-flash" selected/);
  assert.match(view({ coach: { status: 'running' } }), /Thinking/);
  assert.match(view({ coach: { status: 'running' } }), /type="submit"[^>]*disabled/);
  assert.match(view({ coach: { status: 'error', error: 'timed <out>' } }), /timed &lt;out&gt;/);
  assert.match(view(), /Note text is never sent to the model/);
  assert.doesNotMatch(view(), /Settings/, 'T12 grade S3: no Settings tab before T16');
  assert.match(view({ chat: chat([turn('applied')]) }), /<span class="pstate ok">Applied/, 'T12 grade N1: not the #tag link style');
  assert.match(view({ notesShared: true }), /Your notes are shared/);
});

test('empty chat invites a first question; older chats can be reopened', () => {
  const html = view({ chat: null, chats: [{ id: 'c0', title: 'Last week', updatedAt: 'x' }] });
  assert.match(html, /Ask how you are doing on a goal/);
  assert.match(html, /<option value="c0">Last week<\/option>/);
});

test('interrupted proposal states keep recovery controls visible', () => {
  assert.match(view({ chat: chat([turn('applying')]) }), /Apply was interrupted/);
  assert.match(view({ chat: chat([turn('applying')]) }), /data-action="coach-apply"/);
  assert.match(view({ chat: chat([turn('applying')]) }), /data-action="coach-undo"/);
  const undoing = view({ chat: chat([turn('undoing')]) });
  assert.match(undoing, /Undo was interrupted/);
  assert.match(undoing, /data-action="coach-undo"/);
  assert.doesNotMatch(undoing, /data-action="coach-apply"/);
});
