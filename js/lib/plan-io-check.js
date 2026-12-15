// Plan file checks (pure, T8): a daybook.plan/v1 file is JSON with five lists of documents whose links resolve inside the file.
export const PLAN_SCHEMA = 'daybook.plan/v1';
export const PLAN_LISTS = ['goals', 'milestones', 'pursuits', 'weekTargets', 'blocks'];

const isDoc = (d) => d && typeof d === 'object' && !Array.isArray(d) && typeof d.id === 'string' && d.id !== '';
const listErrors = (f) => PLAN_LISTS.flatMap((name) => (!Array.isArray(f[name]) ? [`${name} must be a list.`]
  : f[name].map((d, i) => (isDoc(d) ? null : `${name} ${i + 1} has no id.`)).filter(Boolean)));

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

const parseJson = (text) => { try { return { value: JSON.parse(text) }; } catch { return { error: 'The file is not JSON.' }; } };

// → { ok: true, plan } or { ok: false, errors: [plain sentences] }.
export const parsePlanFile = (text) => {
  const { value: f, error } = parseJson(String(text ?? ''));
  if (error) return { ok: false, errors: [error] };
  if (!f || f.schema !== PLAN_SCHEMA) return { ok: false, errors: [`This is not a ${PLAN_SCHEMA} file (schema: ${f?.schema ?? 'none'}).`] };
  const shape = listErrors(f);
  if (shape.length) return { ok: false, errors: shape };
  const links = linkErrors(f);
  return links.length ? { ok: false, errors: links } : { ok: true, plan: f };
};
