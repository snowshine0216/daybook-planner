import { createCoachActions, currentChat } from '../../js/app/coach-actions.js';
const TODAY = '2026-12-16';
const item = (id, slot) => ({ id, title: `task ${id}`, date: TODAY, slot, hours: 1, category: 'work', notes: '', status: 'open', doneAt: null, defers: [], createdAt: 'c', updatedAt: 'c' });

const OK = (json, id = 'tr_1') => ({ ok: true, id, traceId: 'pl_1', ms: 5, json });
// results: one gateway result per call, in order (the last one repeats).
const conditional = (box, deps) => async (name, doc, stamp) => {
  const prior = box.state[name].find((d) => d.id === doc.id);
  if (box.failChat || (prior ? String(prior.rev ?? prior.updatedAt ?? '') : 'none') !== stamp) return false;
  return deps.put(name, doc);
};

const harness = (results) => {
  const box = { state: { today: TODAY, nowHour: 8, items: [item('a', 9), item('b', 14)], notes: [{ id: 'n', text: 'SECRET', date: TODAY }], goals: [], pursuits: [],
    milestones: [], weekTargets: [], availability: [], chats: [], coach: null }, calls: [], outcomes: [], toasts: [] };
  const colls = (name, f) => { box.state = { ...box.state, [name]: f(box.state[name]) }; };
  const queue = [...results];
  let n = 0;
  const deps = {
    withProposalLock: async (_id, run) => { await run(); return true; },
    getState: () => box.state,
    setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (name, doc) => { if (name === 'items' && doc.id === box.failOn && doc.slot !== 14) return false; colls(name, (l) => [...l.filter((d) => d.id !== doc.id), doc]); return true; },
    remove: async (name, id) => { if (box.failRemove) return false; colls(name, (l) => l.filter((d) => d.id !== id)); return true; },
    toast: (m) => box.toasts.push(m), makeId: (p) => `${p}-${++n}`, now: () => `T${n}`,
    llm: { call: async (job, body) => { box.calls.push({ job, body }); return queue.length > 1 ? queue.shift() : queue[0]; },
      outcome: async (id, o) => { box.outcomes.push([id, o]); return true; } },
  };
  deps.putIf = conditional(box, deps);
  box.deps = deps;
  return { box, coach: createCoachActions(deps) };
};
const turnOf = (box) => currentChat(box.state).turns.at(-1);

export { TODAY, item, OK, harness, turnOf };
