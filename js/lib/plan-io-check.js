// Plan file checks (pure, T8): a daybook.plan/v1 file is JSON with five lists of documents whose links resolve inside the file.
export const PLAN_SCHEMA = 'daybook.plan/v1';
export const PLAN_LISTS = ['goals', 'milestones', 'pursuits', 'weekTargets', 'blocks'];

const isDoc = (d) => d && typeof d === 'object' && !Array.isArray(d) && typeof d.id === 'string' && d.id !== '';
const listErrors = (f) => PLAN_LISTS.flatMap((name) => (!Array.isArray(f[name]) ? [`${name} must be a list.`]
  : f[name].map((d, i) => (isDoc(d) ? null : `${name} ${i + 1} has no id.`)).filter(Boolean)));
// Ids as the server takes them (T8 grade N1): otherwise the merge fails with a misleading "connection" message.
const ID = /^[\w.:-]{1,120}$/;
const idErrors = (f) => PLAN_LISTS.flatMap((name) => f[name].filter((d) => !ID.test(d.id) || /^\.+$/.test(d.id))
  .map((d) => `${name}: the id ${d.id} has characters a plan id cannot have.`));
// The same id twice in one list would merge as one document while the preview counts two (T8 grade S2).
const dupeErrors = (f) => PLAN_LISTS.flatMap((name) => [...new Set(f[name].map((d) => d.id).filter((id, i, all) => all.indexOf(id) !== i))]
  .map((id) => `${name}: the id ${id} is used twice.`));

const named = (d) => `“${d.title ?? d.weekKey ?? d.id}”`;
const missing = (what, d, field, ids, target) => (d[field] && !ids.has(d[field]) ? [`${what} ${named(d)} points to ${target} ${d[field]}, which is not in the file.`] : []);

const linkErrors = (f) => {
  const ids = (name) => new Set(f[name].map((d) => d.id));
  const [g, m, p] = [ids('goals'), ids('milestones'), ids('pursuits')];
  return [
    ...f.milestones.flatMap((d) => (d.goalId ? missing('Milestone', d, 'goalId', g, 'goal') : [`Milestone ${named(d)} has no goal.`])),
    ...f.pursuits.flatMap((d) => [...missing('Pursuit', d, 'goalId', g, 'goal'), ...missing('Pursuit', d, 'milestoneId', m, 'milestone'),
      ...(d.prerequisites ?? []).filter((x) => !p.has(x)).map((x) => `Pursuit ${named(d)} needs ${x} first, which is not in the file.`)]),
    ...f.weekTargets.flatMap((d) => missing('Week target', d, 'pursuitId', p, 'pursuit')),
    ...f.blocks.flatMap((d) => missing('block', { ...d, title: `${d.title ?? ''} ${d.date ?? ''}`.trim() }, 'pursuitId', p, 'pursuit')),
  ];
};

// Field values (T8 grade S3): what the app's own model needs, so a file cannot put a block at 30:00 or break the merge.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = (x) => typeof x === 'string' && DATE.test(x);
const txt = (x) => typeof x === 'string' && x.trim() !== '';
const within = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const timeOk = (b) => {
  if (Number.isInteger(b.durationMin)) {
    const okDur = whole(b.durationMin, 5, 720);
    return b.startMin == null ? okDur : whole(b.startMin, 0, 1439) && okDur && b.startMin + b.durationMin <= 1440;
  }
  return (b.slot == null ? true : whole(b.slot, 0, 23) && b.slot + b.hours <= 24) && whole(b.hours, 1, 12);
};
const RULES = {
  goals: ['Goal', (d) => [[d.kind === 'outcome', 'only outcome goals (kind "outcome") belong in a plan file'], [txt(d.title), 'title must be text'], [date(d.startDate) && date(d.targetDate), 'startDate and targetDate must be YYYY-MM-DD'],
    [within(d.weeklyBudgetHours, 0, 84), 'weeklyBudgetHours must be 0-84']]],
  milestones: ['Milestone', (d) => [[txt(d.title), 'title must be text'], [typeof d.month === 'string' && /^\d{4}-\d{2}$/.test(d.month), 'month must be YYYY-MM'],
    [within(d.effortHours, 0, 2000), 'effortHours must be 0-2000']]],
  pursuits: ['Pursuit', (d) => [[txt(d.title), 'title must be text'], [within(d.effortHours, 0, 1000), 'effortHours must be 0-1000'],
    [d.deadline == null || d.deadline === '' || date(d.deadline), 'deadline must be YYYY-MM-DD'],
    [d.resources == null || (Array.isArray(d.resources) && d.resources.every((url) => typeof url === 'string')), 'resources must be a list of strings'],
    [d.prerequisites == null || (Array.isArray(d.prerequisites) && d.prerequisites.every((id) => typeof id === 'string' && ID.test(id) && !/^\.+$/.test(id))), 'prerequisites must be a list of ids']]],
  weekTargets: ['Week target', (d) => [[typeof d.weekKey === 'string' && /^\d{4}-W\d{2}$/.test(d.weekKey), 'weekKey must be YYYY-Www'], [within(d.hours, 0, 84), 'hours must be 0-84']]],
  blocks: ['Block', (d) => [[txt(d.pursuitId), 'a block must belong to a pursuit (pursuitId)'], [txt(d.title), 'title must be text'], [d.date == null || date(d.date), 'date must be YYYY-MM-DD'],
    [timeOk(d), 'slot must be a whole hour 0-23; hours must be 1-12 and end by midnight']]],
};
const rowName = (name, d) => (name === 'blocks' ? `“${`${d.title ?? ''} ${d.date ?? ''}`.trim()}”` : named(d));
const valueErrors = (f) => PLAN_LISTS.flatMap((name) => f[name].flatMap((d) => {
  const bad = RULES[name][1](d).filter(([ok]) => !ok).map(([, why]) => why);
  return bad.length ? [`${RULES[name][0]} ${rowName(name, d)}: ${bad.join('; ')}.`] : [];
}));

const parseJson = (text) => { try { return { value: JSON.parse(text) }; } catch { return { error: 'The file is not JSON.' }; } };

// → { ok: true, plan } or { ok: false, errors: [plain sentences] }.
export const parsePlanFile = (text) => {
  const { value: f, error } = parseJson(String(text ?? ''));
  if (error) return { ok: false, errors: [error] };
  if (!f || f.schema !== PLAN_SCHEMA) return { ok: false, errors: [`This is not a ${PLAN_SCHEMA} file (schema: ${f?.schema ?? 'none'}).`] };
  const firstBad = [listErrors, idErrors, dupeErrors, valueErrors, linkErrors].reduce((found, rule) => (found.length ? found : rule(f)), []);
  return firstBad.length ? { ok: false, errors: firstBad } : { ok: true, plan: f };
};
