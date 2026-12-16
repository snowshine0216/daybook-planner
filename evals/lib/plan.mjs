// Eval run plan (pure, T10): CLI options → suites, registry model ids, and the job list. Jobs go repeat by repeat, so a
// spend-capped run still covers every case and model once before any repeat.
export const SUITES = ['schedule', 'intake', 'breakdown', 'summary', 'coach'];
export const MODEL_ALIASES = { qwen: 'qwen3.8-flash', deepseek: 'deepseek-flash', 'qwen-nothink': 'qwen-nothink' };

const list = (s) => String(s ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const posNum = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

// → { suites, models, repeats, maxCny, concurrency, judge, only } or { error }.
export const planOf = (o = {}) => {
  const suites = o.suite === 'all' || !o.suite ? SUITES : list(o.suite);
  const badSuite = suites.find((s) => !SUITES.includes(s));
  if (badSuite) return { error: `unknown suite ${badSuite} (use ${SUITES.join(', ')} or all)` };
  const models = list(o.models ?? 'qwen,deepseek').map((m) => MODEL_ALIASES[m] ?? m);
  const known = new Set(Object.values(MODEL_ALIASES).concat(Object.keys(MODEL_ALIASES)));
  const badModel = models.find((m) => !known.has(m));
  if (badModel) return { error: `unknown model ${badModel} (use ${Object.keys(MODEL_ALIASES).join(', ')})` };
  return { suites, models, repeats: Math.floor(posNum(o.repeats, 3)), maxCny: posNum(o['max-cny'], 15),
    concurrency: Math.min(8, Math.floor(posNum(o.concurrency, 4))), judge: o.judge !== false, only: list(o.cases) };
};

export const jobsOf = (plan, cases, runId) => Array.from({ length: plan.repeats }, (_, r) => r)
  .flatMap((repeat) => cases.filter((c) => plan.suites.includes(c.suite) && (!plan.only.length || plan.only.includes(c.id)))
    .flatMap((c) => plan.models.map((model) => ({ c, model, repeat, traceId: `ev_${runId}_${c.id}_${model}_r${repeat + 1}` }))));

// The judge is the other model family: qwen answers are judged by deepseek and the other way round.
export const judgeFor = (model) => (model === 'deepseek-flash' ? 'qwen3.8-flash' : 'deepseek-flash');
