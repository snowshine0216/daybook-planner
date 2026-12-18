// Pure correction-ledger verification (C02, D7): every correction in verification/corrections.md
// must bind to executed, passing checks (rules, unit tests, and/or journeys).
const normalizePath = (p) => String(p ?? '').replaceAll('\\', '/').replace(/^\.\//, '');

export const parseCorrectionIds = (markdown) => markdown.split('\n')
  .map((line) => line.split('|').map((c) => c.trim()))
  .filter((cells) => /^C\d+$/.test(cells[1] ?? ''))
  .map((cells) => cells[1]);

const checkUnit = (id, spec, results) => {
  const target = normalizePath(spec.file);
  const hits = results.filter((r) => normalizePath(r.file) === target && r.name === spec.name);
  if (!hits.length) return [`${id}: missing unit test ${target} :: ${spec.name}`];
  if (hits.length !== 1) return [id + ': ambiguous unit test ' + spec.name];
  const bad = hits.filter((r) => r.status !== 'passed');
  if (bad.length) return bad.map((r) => `${id}: unit test ${r.status}: ${target} :: ${spec.name}`);
  return [];
};

const checkEntry = (id, entry, { unitResults, verdict, rulesPassed, executedRules }) => {
  if (!entry) return [`${id}: unregistered in correction-checks.json`];
  const rules = entry.rules ?? [];
  const units = entry.unit ?? [];
  const journeys = entry.journeys ?? [];
  if (!rules.length && !units.length && !journeys.length) return [`${id}: no executable checks declared`];
  return [
    ...(new Set(rules).size !== rules.length ? [id + ': duplicate rule'] : []),
    ...rules.filter(rule => executedRules.filter(r => r === rule).length !== 1).map(rule => id + ': unexecuted rule ' + rule),
    ...(!rulesPassed ? rules.map((r) => `${id}: rule check did not pass (${r})`) : []),
    ...units.flatMap((u) => checkUnit(id, u, unitResults)),
    ...journeys.filter((j) => !(verdict?.journeys?.[j]?.ok === true && Number.isInteger(verdict.journeys[j].checks) && verdict.journeys[j].checks > 0))
      .map((j) => `${id}: missing or failed journey ${j}`),
  ];
};

export const verifyCorrections = ({ ledgerIds, registry, unitResults = [], verdict = null, rulesPassed = false, executedRules = [] }) => {
  const known = new Set(ledgerIds);
  const problems = [
    ...(known.size !== ledgerIds.length ? ['Duplicate ledger row'] : []),
    ...ledgerIds.flatMap((id) => checkEntry(id, registry[id], { unitResults, verdict, rulesPassed, executedRules })),
    ...Object.keys(registry).filter((id) => !known.has(id)).map((id) => `${id}: orphan entry not in corrections.md`),
  ];
  return { ok: problems.length === 0 && ledgerIds.length > 0, checked: ledgerIds.length, problems };
};
