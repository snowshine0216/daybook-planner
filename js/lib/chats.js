// Coach chats (pure, T12): one doc per conversation in the `chats` collection; turns are {id, role: user|coach, text, at,
// callId?, traceId?, proposal?: {summary, ops, errors, status: proposed|applied|undone|dismissed, undo?}}.
const HISTORY = 12;

// The first message as the title; a long one is cut at a word and marked with an ellipsis.
const titleOf = (text) => {
  const t = String(text ?? '').trim().replace(/\s+/g, ' ');
  if (t.length <= 60) return t;
  const cut = t.slice(0, 60);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 30 ? cut.lastIndexOf(' ') : 60)}…`;
};

export const newChat = (now, id) => ({ id, title: '', createdAt: now, updatedAt: now, turns: [] });

export const addTurns = (chat, turns, now) => {
  const all = [...chat.turns, ...turns.map((t) => ({ at: now, ...t }))];
  const first = all.find((t) => t.role === 'user');
  return { ...chat, title: chat.title || titleOf(first?.text), turns: all, updatedAt: now };
};

export const updateTurn = (chat, turnId, fn, now) =>
  ({ ...chat, turns: chat.turns.map((t) => (t.id === turnId ? fn(t) : t)), updatedAt: now });

export const latestChat = (chats) => chats.toSorted((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0] ?? null;

// The last turns as model messages, starting on a user turn so roles alternate from the start.
export const historyOf = (chat) => {
  const last = (chat?.turns ?? []).slice(-HISTORY);
  const from = last.findIndex((t) => t.role === 'user');
  return (from < 0 ? [] : last.slice(from)).map((t) => ({ role: t.role === 'user' ? 'user' : 'assistant', content: t.text }));
};
