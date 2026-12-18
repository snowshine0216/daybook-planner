// Pure verdict for a verify run (Rule 1: done = proven). Nothing proven, a partial run or a missing journey → FAIL.
const STEPS = ['rules', 'typecheck', 'unit', 'mutate', 'e2e'];

const journeySummary = (checks) => ({
  ok: checks.length > 0 && checks.every((c) => c.ok),
  checks: checks.length,
  failed: checks.length ? checks.filter((c) => !c.ok).map((c) => c.name) : ['no checks recorded'],
});

const stepFailures = (steps) => [
  ...STEPS.filter((n) => !steps.some((s) => s.name === n)).map((n) => `step:${n} did not run`),
  ...STEPS.filter(n => steps.filter(s => s.name === n).length > 1).map(n => 'duplicate step:' + n),
  ...steps.filter((s) => s.ok !== true).map((s) => `step:${s.name}`),
];

export const buildVerdict = (steps, journeyChecks, meta, required = []) => {
  const journeys = Object.fromEntries(Object.entries(journeyChecks).map(([id, cs]) => [id, journeySummary(cs)]));
  const failed = [
    ...stepFailures(steps),
    ...Object.entries(journeys).flatMap(([id, j]) => j.failed.map((n) => `${id}:${n}`)),
    ...required.filter((id) => !journeys[id]).map((id) => `missing journey ${id}`),
    ...(meta.grep ? [`partial run (--grep ${meta.grep}) cannot close a task`] : []),
    ...(meta.mode === 'fast' ? ['fast check cannot substitute for full verification'] : []),
    ...(meta.corrections && !meta.corrections.ok ? meta.corrections.problems.map((p) => `correction:${p}`) : []),
  ];
  const proven = Object.keys(journeys).length > 0;
  return { ...meta, verdict: failed.length === 0 && proven ? 'PASS' : 'FAIL', steps, journeys, required, failed };
};

// Omit task for the mandatory full suite. A re-grade still belongs to its original task.
export const journeysForTask = (markdown, task) => markdown.split('\n')
  .map(line => line.split('|').map(c => c.trim()))
  .filter(cells => /^J\d+[a-z]?$/.test(cells[1] ?? ''))
  .filter(cells => !task || cells[4].split(/,\s*/).some(id => id.replace(/ re-grade$/, '') === task))
  .map(cells => cells[1]);
