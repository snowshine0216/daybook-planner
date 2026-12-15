// Pure verdict for a verify run (Rule 1: done = proven). Nothing proven → FAIL.
const journeySummary = (checks) => ({
  ok: checks.every((c) => c.ok), checks: checks.length, failed: checks.filter((c) => !c.ok).map((c) => c.name),
});

export const buildVerdict = (steps, journeyChecks, meta) => {
  const journeys = Object.fromEntries(Object.entries(journeyChecks).map(([id, cs]) => [id, journeySummary(cs)]));
  const failed = [
    ...steps.filter((s) => !s.ok).map((s) => `step:${s.name}`),
    ...Object.entries(journeys).flatMap(([id, j]) => j.failed.map((n) => `${id}:${n}`)),
  ];
  const proven = Object.keys(journeys).length > 0;
  return { ...meta, verdict: failed.length === 0 && proven ? 'PASS' : 'FAIL', steps, journeys, failed };
};
