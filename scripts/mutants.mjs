// Targeted mutation catalog for Daybook (C09, D7): scheduling/time/recurrence and gate policy batches.
export const MUTANTS = [
  {
    id: 'time-midnight-parse', batch: 'scheduling', file: 'js/lib/time.js',
    find: 'if (h === 24 && min === 0) return /** @type {MinuteOfDay} */ (DAY_MINUTES);',
    replace: 'if (h === 24 && min === 0) return null;',
    tests: ['tests/lib/time.test.mjs'],
  },
  {
    id: 'time-clamp-midnight', batch: 'scheduling', file: 'js/lib/time.js',
    find: 'Math.min(MAX_DURATION, Math.max(1, DAY_MINUTES - /** @type {number} */ (startMin)))',
    replace: 'MAX_DURATION',
    tests: ['tests/lib/time.test.mjs'],
  },
  {
    id: 'avail-override-precedence', batch: 'scheduling', file: 'js/lib/availability.js',
    find: 'if (input.overrides && Object.hasOwn(input.overrides, date)) return input.overrides[date];',
    replace: 'if (false && input.overrides) return input.overrides[date];',
    tests: ['tests/lib/schedule-minute-fuzz.test.mjs', 'tests/lib/schedule.test.mjs'],
  },
  {
    id: 'recurrence-skip-exceptions', batch: 'scheduling', file: 'js/lib/recurrence.js',
    find: '.filter((d) => !skip.has(d) && matches(series, d))',
    replace: '.filter((d) => matches(series, d))',
    tests: ['tests/lib/recurrence.test.mjs', 'tests/lib/schedule-minute-fuzz.test.mjs'],
  },
  {
    id: 'schedule-daily-cap', batch: 'scheduling', file: 'js/lib/schedule.js',
    find: 'return mins + used > cap ? [v(\'daily_cap\',',
    replace: 'return mins + used > cap + 60 ? [v(\'daily_cap\',',
    tests: ['tests/lib/schedule.test.mjs'],
  },
  {
    id: 'schedule-pins-kept', batch: 'scheduling', file: 'js/lib/schedule.js',
    find: 'effort, pinsKept, gaveUp',
    replace: 'effort, gaveUp',
    tests: ['tests/lib/schedule.test.mjs'],
  },
  {
    id: 'schedule-recurring-dup', batch: 'scheduling', file: 'js/lib/schedule.js',
    find: 'if (seen.has(b.date)) out.push(v(\'recurring_duplicate\',',
    replace: 'if (false && seen.has(b.date)) out.push(v(\'recurring_duplicate\',',
    tests: ['tests/lib/schedule.test.mjs', 'tests/lib/schedule-minute-fuzz.test.mjs'],
  },
  {
    id: 'greedy-prereq-order', batch: 'scheduling', file: 'js/lib/greedy.js',
    find: '&& (!earliest || atMin(date, m) >= earliest)',
    replace: '&& true',
    tests: ['tests/lib/schedule.test.mjs', 'tests/lib/schedule.fuzz.test.mjs'],
  },
  {
    id: 'gate-missing-criterion', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'requireProof(hits.length > 0, `Missing required criterion: ${cid}`);',
    replace: 'requireProof(hits.length >= 0, `Missing required criterion: ${cid}`);',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    id: 'gate-duplicate-criterion', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'requireProof(hits.length === 1, `Duplicate criterion: ${cid}`);',
    replace: 'requireProof(hits.length >= 1, `Duplicate criterion: ${cid}`);',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    id: 'gate-evidence-type', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'if (re) requireProof(re.test(evidence), `Evidence for ${cid} must cite ${tok}`);',
    replace: 'if (re) requireProof(evidence.length > 0, `Evidence for ${cid} must cite ${tok}`);',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    id: 'gate-signature-verify', batch: 'gate', file: 'scripts/gate-policy.mjs',
    find: 'requireProof(verify(null, Buffer.from(body), publicKey, Buffer.from(match[1], \'base64\')), \'Invalid grade signature\');',
    replace: 'requireProof(Boolean(publicKey), \'Invalid grade signature\');',
    tests: ['tests/scripts/gate.test.mjs'],
  },
  {
    id: 'gate-fast-mode-reject', batch: 'gate', file: 'scripts/completion.mjs',
    find: 'if (run.mode === \'fast\' || run.corrections?.ok === false) return false;',
    replace: 'if (false && run.mode === \'fast\') return false;',
    tests: ['tests/scripts/completion.test.mjs'],
  },
  {
    id: 'corrections-skipped-reject', batch: 'gate', file: 'scripts/corrections.mjs',
    find: 'const bad = hits.filter((r) => r.status !== \'passed\');',
    replace: 'const bad = hits.filter((r) => r.status === \'failed\');',
    tests: ['tests/scripts/corrections.test.mjs'],
  },
];

export const applyMutant = (source, mutant) => {
  if (!source.includes(mutant.find)) throw new Error(`mutant ${mutant.id}: target not found in ${mutant.file}`);
  return source.replace(mutant.find, mutant.replace);
};
