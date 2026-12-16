// Shared harness for the brief and check-in action tests (T14): a fake store (optionally a shared "server" between tabs) and
// a fake gateway. The clock is fixed: conditional writes must not rely on time.
import { createBriefActions } from '../../js/app/brief-actions.js';

export const WED = '2026-12-16';
export const SUN = '2026-12-20';
export const P1 = { id: 'p1', goalId: 'g1', milestoneId: null, title: 'Write chapter 1', effortHours: 12, deadline: '2027-01-31', minSession: 1, maxSession: 2, prerequisites: [], status: 'active' };
export const ALL = ['items', 'notes', 'goals', 'reviews', 'pursuits', 'availability', 'milestones', 'weekTargets', 'roadmaps', 'chats', 'briefs', 'settings'];
export const OK = (text, id = 'tr_1') => ({ ok: true, id, traceId: 'pl_1', ms: 5, json: { text } });

export const harness = ({ today = WED, nowHour = 8, results = [OK('Have a good day.')], server = null, onCall = () => {} } = {}) => {
  const box = { state: { today, nowHour, items: [], notes: [{ id: 'n', date: today, text: 'SECRET' }], goals: [{ id: 'g1', kind: 'outcome', title: 'Thesis', startDate: '2026-12-01', targetDate: '2027-03-31', weeklyBudgetHours: 6 }],
    pursuits: [P1], milestones: [], weekTargets: [{ weekKey: '2026-W52', pursuitId: 'p1', hours: 3 }], availability: [], briefs: [], settings: [], planCap: 3, briefModel: 'deepseek-flash', loaded: ALL },
  calls: [], outcomes: [], toasts: [], writes: [] };
  const queue = [...results];
  let n = 0;
  const colls = (name, f) => { box.state = { ...box.state, [name]: f(box.state[name]) }; };
  const deps = {
    getState: () => box.state,
    setState: (p) => { box.state = { ...box.state, ...(typeof p === 'function' ? p(box.state) : p) }; },
    put: async (name, doc) => {
      box.writes.push([name, doc.id, doc.status]);
      box.docs = [...(box.docs ?? []), doc];
      if (server?.[name]) server[name] = [...server[name].filter((d) => d.id !== doc.id), doc];
      colls(name, (l) => [...l.filter((d) => d.id !== doc.id), doc]);
      return true;
    },
    remove: async (name, id) => { colls(name, (l) => l.filter((d) => d.id !== id)); return true; },
    // Compare-and-swap against the "server" (shared between tabs when given); the tab's own copy follows on success.
    putIf: async (name, doc, ifUpdated) => {
      const srv = server ?? box.state;
      const cur = srv[name].find((d) => d.id === doc.id);
      if ((cur ? String(cur.rev ?? cur.updatedAt ?? '') : 'none') !== ifUpdated) return false;
      return deps.put(name, doc);
    },
    toast: (m) => box.toasts.push(m), makeId: (p) => `${p}-${++n}`, now: () => `${box.state.today}T0${box.state.nowHour === 8 ? 0 : 1}:00:00.000Z`, // a fixed clock: stamps must not rely on time
    llm: { call: async (job, body) => { box.calls.push({ job, body }); onCall(job); return queue.length > 1 ? queue.shift() : queue[0]; },
      outcome: async (id, o) => { box.outcomes.push([id, o]); return true; } },
  };
  return { box, deps, briefs: createBriefActions(deps) };
};
export const brief = (box, id) => box.state.briefs.find((b) => b.id === id);
