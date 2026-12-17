// Brief actions (T14): run the briefs that are due (once per period) and regenerate one. A pending record is written
// before the LLM call so a reload does not run it twice. Apply / undo / dismiss of the check-in live in checkin-actions.js.
import { dueBriefs, pendingBrief, proactiveOf, briefId, isLocked, stampOf } from '../lib/briefs.js';
import { runBrief, briefPlan } from '../lib/brief-run.js';
import { roadmapCtx } from './roadmap-actions.js';
import { apply, undo, dismiss } from './checkin-actions.js';

const ALL = ['items', 'notes', 'goals', 'pursuits', 'milestones', 'weekTargets', 'availability', 'briefs', 'settings'];
const running = (s, kind) => Boolean(s.briefRunning?.[kind]);
const setRunning = (deps, kind, on) => deps.setState((s) => ({ briefRunning: { ...(s.briefRunning ?? {}), [kind]: on } }));

const revised = (deps, doc) => ({ ...doc, updatedAt: deps.now(), rev: deps.makeId('rev') });

// The pending record is a claim: it lands only if the record is still the copy this tab read, so of two tabs (or a
// tab and the CLI) one calls the model. The final write lands only if nobody changed the record since the claim.
const runOne = async (deps, kind, s) => {
  const [startedAt, ctx] = [deps.now(), roadmapCtx(s)];
  const plan = briefPlan(kind, s, ctx);
  const pending = { ...pendingBrief(kind, s.today, startedAt, s.briefModel, plan.facts), rev: deps.makeId('rev') };
  if (!(await deps.putIf('briefs', pending, stampOf(s.briefs.find((b) => b.id === pending.id))))) return;
  const record = await runBrief({ kind, data: s, ctx, plan, model: s.briefModel, now: startedAt, startedAt,
    traceId: `pl_${deps.makeId('brief')}`, call: deps.llm.call, outcome: deps.llm.outcome });
  await deps.putIf('briefs', revised(deps, record), pending.rev);
};

const generate = (deps) => async (kind) => {
  const s = deps.getState();
  if (running(s, kind)) return;
  setRunning(deps, kind, true);
  try { await runOne(deps, kind, s); } finally { setRunning(deps, kind, false); }
};

const runDue = (deps, gen) => async () => {
  const s = deps.getState();
  if (!ALL.every((c) => s.loaded.includes(c))) return;
  const due = dueBriefs(s.briefs, { today: s.today, nowHour: s.nowHour, nowMs: Date.parse(deps.now()) }, proactiveOf(s.settings)).filter((k) => !running(s, k));
  for (const kind of due) await gen(kind);
};

// Regenerate replaces the record of the current period only: never last week's check-in still shown on Monday (D1), and
// never an applied one (its undo would be lost).
const regenerate = (deps, gen) => (kind) => {
  const s = deps.getState();
  const b = s.briefs.find((x) => x.id === briefId(kind, s.today));
  return b && !isLocked(b) ? gen(kind) : undefined;
};

export const createBriefActions = (deps) => {
  const gen = generate(deps);
  return { runDue: runDue(deps, gen), regenerate: regenerate(deps, gen), apply: apply(deps), undo: undo(deps), dismiss: dismiss(deps) };
};
